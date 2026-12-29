import { NextResponse, type NextRequest } from "next/server";
import { getDb, increment } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { getLimits, getStore, statsPath, storePath } from "@/lib/data/queries";
import { todayKey } from "@/lib/format";
import { removeImages, saveImage } from "@/lib/storage/server";
import { refreshStore } from "@/lib/actions/helpers";

export const runtime = "nodejs";

/** Tope de lo que se acepta antes de normalizar; las funciones sin servidor rechazan cuerpos de ~6 MB. */
const MAX_INCOMING_BYTES = 4_500_000;

const TYPES: Record<string, string> = { "image/webp": "webp", "image/jpeg": "jpg", "image/png": "png" };

/** Lado máximo guardado: 2000 px en productos, 512 px en logos. */
const PRODUCT_SIDE = 2000;
const LOGO_SIDE = 512;
/** Calidades que se prueban, de mayor a menor, hasta que la foto quepa en el tope de almacenamiento. */
const QUALITIES = [88, 82, 76, 70, 64];

type Sharp = (typeof import("sharp"))["default"];

/** Una sola codificación a WebP: la mejor calidad que quepa; si ni así cabe, se reduce el lado y se vuelve a intentar. */
async function encodeWebp(sharp: Sharp, input: Buffer, side: number, maxBytes: number): Promise<Buffer> {
  const base = sharp(input).rotate().resize({ width: side, height: side, fit: "inside", withoutEnlargement: true });
  for (const quality of QUALITIES) {
    const out = await base.clone().webp({ quality, effort: 4 }).toBuffer();
    if (out.length <= maxBytes) return out;
  }
  if (side <= 800) throw new Error("too-big");
  return encodeWebp(sharp, input, Math.round(side * 0.8), maxBytes);
}

/** Verifica los primeros bytes: el Content-Type lo manda el cliente y no es de fiar. */
function matchesSignature(b: Buffer, type: string) {
  if (type === "image/jpeg") return b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  if (type === "image/png") return b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (type === "image/webp") return b.length > 12 && b.subarray(0, 4).toString("ascii") === "RIFF" && b.subarray(8, 12).toString("ascii") === "WEBP";
  return false;
}

/** Sube una foto ya comprimida en el navegador. */
export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ ok: false, error: "Tu sesión terminó. Vuelve a entrar." }, { status: 401 });

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  const kind = form?.get("kind") === "logo" ? "logo" : "product";
  if (!(file instanceof File)) return NextResponse.json({ ok: false, error: "No llegó ninguna foto." }, { status: 400 });

  if (!TYPES[file.type]) return NextResponse.json({ ok: false, error: "Usa una foto JPG, PNG o WebP." }, { status: 415 });

  const limits = await getLimits();
  // Lo que llega puede ser más grande que lo que se guarda (un navegador que no pudo comprimir a WebP manda JPEG o PNG):
  // el límite de lo guardado se aplica después de normalizar. Este tope solo protege al servidor.
  if (file.size > MAX_INCOMING_BYTES) {
    return NextResponse.json({ ok: false, error: "La foto pesa demasiado. Intenta con otra." }, { status: 413 });
  }

  let bytes: Buffer = Buffer.from(await file.arrayBuffer());
  if (!matchesSignature(bytes, file.type)) {
    return NextResponse.json({ ok: false, error: "Ese archivo no es una foto válida. Usa una foto JPG, PNG o WebP." }, { status: 415 });
  }

  // Respaldo en el servidor: aunque el navegador ya comprimió, se normaliza siempre
  // (orientación, sin metadatos, tamaño máximo y WebP) para no depender del cliente.
  let contentType = file.type;
  try {
    const sharp = (await import("sharp")).default;
    const side = kind === "logo" ? LOGO_SIDE : PRODUCT_SIDE;
    const meta = await sharp(bytes).metadata();
    // Un WebP que el navegador ya dejó en tamaño, sin metadatos, sin animación y dentro del tope se guarda tal cual:
    // recomprimirlo sumaría una segunda pérdida de calidad sin ganar peso.
    const ready =
      file.type === "image/webp" &&
      bytes.length <= limits.maxStoredBytes &&
      Math.max(meta.width ?? Infinity, meta.height ?? Infinity) <= side &&
      !meta.exif &&
      !meta.xmp &&
      !((meta.pages ?? 1) > 1);
    if (!ready) bytes = await encodeWebp(sharp, bytes, side, limits.maxStoredBytes);
    contentType = "image/webp";
  } catch {
    return NextResponse.json({ ok: false, error: "No pudimos procesar esa foto. Prueba con otra." }, { status: 415 });
  }
  if (bytes.length > limits.maxStoredBytes) {
    return NextResponse.json({ ok: false, error: "La foto pesa demasiado. Intenta con otra." }, { status: 413 });
  }

  const store = await getStore(user.uid);
  if (!store) return NextResponse.json({ ok: false, error: "Primero crea tu tienda." }, { status: 400 });

  const db = await getDb();
  // Tope diario de subidas para evitar abuso del almacenamiento.
  const dayPath = `${statsPath(user.uid)}/${todayKey()}`;
  const day = await db.get<{ uploads?: number }>(dayPath);
  // Las cuentas con plan a la medida (Galaxia) cargan catálogos de más de mil productos: su tope es mayor.
  const dailyCap = store.customPlan === "galaxia" ? 1500 : 80;
  if ((day?.uploads ?? 0) >= dailyCap) {
    return NextResponse.json({ ok: false, error: "Subiste muchas fotos hoy. Vuelve a intentarlo mañana." }, { status: 429 });
  }
  await db.set(dayPath, { date: todayKey(), uploads: increment(1) }, { merge: true });

  const name = `${Date.now().toString(36)}-${db.newId().slice(0, 8)}.webp`;
  const image = await saveImage(`u/${user.uid}/${kind}/${name}`, bytes, contentType);

  if (kind === "logo") {
    const previous = store.logo?.path;
    await db.update(storePath(user.uid), { logo: image, updatedAt: Date.now() });
    if (previous) await removeImages([previous]);
    refreshStore(store.slug);
  }

  return NextResponse.json({ ok: true, image });
}
