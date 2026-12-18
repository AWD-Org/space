import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { backendReady, getDb } from "@/lib/db";
import { enforcePlanLimits } from "@/lib/billing/enforce";
import { pastDueDeadline } from "@/lib/plan";
import type { Store } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_STORES = 2000;

function authorized(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return null; // sin secreto configurado la ruta no corre
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

/**
 * Tarea diaria: a las cuentas con el cobro pendiente cuya gracia ya venció les ajusta los productos y las categorías
 * al plan gratis. Es lo único que depende del paso del tiempo y no de un evento de Stripe.
 * Protegida con `Authorization: Bearer <CRON_SECRET>`; la dispara la función programada de Netlify.
 */
export async function GET(req: NextRequest) {
  const ok = authorized(req);
  if (ok === null) return NextResponse.json({ ok: false, error: "CRON_SECRET no está configurado." }, { status: 503 });
  if (!ok) return NextResponse.json({ ok: false }, { status: 401 });
  if (!backendReady()) return NextResponse.json({ ok: false, error: "Sin base de datos." }, { status: 503 });

  const db = await getDb();
  const stores = await db.list<Store>("stores", { limit: MAX_STORES });
  const now = Date.now();
  const due = stores.filter((s) => s.subscription?.status === "past_due" && !s.subscription.courtesy && now >= pastDueDeadline(s.subscription));
  let adjusted = 0;
  for (const s of due) {
    try {
      const r = await enforcePlanLimits(s.id);
      if (r.locked > 0 || r.categoriesLocked > 0) adjusted++;
    } catch (e) {
      console.error("plan-enforcement", s.id, e instanceof Error ? e.message : e);
    }
  }
  return NextResponse.json({ ok: true, checked: due.length, adjusted }, { headers: { "Cache-Control": "no-store" } });
}
