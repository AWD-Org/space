"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { requireAdminForAction, superAdminEmails } from "@/lib/admin";
import { ADMIN_TAG } from "@/lib/data/admin";
import { getStore, storePath } from "@/lib/data/queries";
import { parsePriceInput } from "@/lib/format";
import { firstError, subscriptionSchema } from "@/lib/validators";
import type { ActionResult, Store, Subscription } from "@/lib/types";
import { enforcePlanLimits } from "@/lib/billing/enforce";
import { findAccountByEmail, purgeAccount } from "@/lib/account-purge";
import { refreshStore, run, UserError } from "./helpers";

const ID = /^[A-Za-z0-9_-]{6,128}$/;

async function target(storeId: string) {
  if (!ID.test(storeId)) throw new UserError("Tienda no válida.");
  const store = await getStore(storeId);
  if (!store) throw new UserError("No encontramos esa tienda.");
  return store;
}

async function audit(by: string, storeId: string, action: string, detail: Record<string, unknown>) {
  const db = await getDb();
  await db.set(`adminLog/${db.newId()}`, { at: Date.now(), by, storeId, action, detail });
}

function done(slug: string) {
  revalidateTag(ADMIN_TAG);
  revalidatePath("/admin", "layout");
  refreshStore(slug);
}

/** Guarda la suscripción de una cuenta (se administra a mano). */
export async function setSubscription(storeId: string, input: Record<string, unknown>): Promise<ActionResult> {
  return run(async () => {
    const admin = await requireAdminForAction({ fresh: true });
    const parsed = subscriptionSchema.safeParse(input);
    if (!parsed.success) throw new UserError(firstError(parsed.error));
    const store = await target(storeId);
    const v = parsed.data;
    let renewsAt: number | null = null;
    if (v.renewsOn) {
      renewsAt = new Date(`${v.renewsOn}T12:00:00Z`).getTime();
      if (Number.isNaN(renewsAt)) throw new UserError("Fecha no válida.");
    }
    let amountCents: number | null = null;
    if (v.amount && !v.courtesy) {
      amountCents = parsePriceInput(v.amount);
      if (amountCents == null || amountCents < 0 || amountCents > 100_000_000) throw new UserError("Monto no válido.");
    }
    const prev = store.subscription;
    const subscription: Subscription = {
      ...(prev?.stripeCustomerId ? { stripeCustomerId: prev.stripeCustomerId } : {}),
      ...(prev?.stripeSubscriptionId ? { stripeSubscriptionId: prev.stripeSubscriptionId } : {}),
      planName: v.planName, status: v.status, renewsAt, amountCents, note: v.note, updatedAt: Date.now(),
      ...(v.billing ? { billing: v.billing } : {}),
      ...(v.courtesy ? { courtesy: true } : {}),
      ...(v.status === "past_due" ? { pastDueSince: prev?.status === "past_due" && prev.pastDueSince ? prev.pastDueSince : Date.now() } : {}),
    };
    const db = await getDb();
    await db.update(storePath(storeId), { subscription });
    await enforcePlanLimits(storeId, { restore: true });
    await audit(admin.email!, storeId, "setSubscription", { status: v.status, planName: v.planName, renewsAt, billing: v.billing || null, courtesy: !!v.courtesy });
    done(store.slug);
    return undefined;
  });
}

/** Publica o despublica una tienda, o abre y cierra sus pedidos. */
export async function setStoreState(storeId: string, input: { status?: "draft" | "published"; isOpen?: boolean; resumePause?: boolean }): Promise<ActionResult> {
  return run(async () => {
    const admin = await requireAdminForAction({ fresh: true });
    const store = await target(storeId);
    const patch: Record<string, unknown> = { updatedAt: Date.now() };
    if (input.status !== undefined) {
      if (input.status !== "draft" && input.status !== "published") throw new UserError("Estado no válido.");
      patch.status = input.status;
    }
    if (input.isOpen !== undefined) {
      if (typeof input.isOpen !== "boolean") throw new UserError("Valor no válido.");
      patch.isOpen = input.isOpen;
    }
    if (input.resumePause === true) patch.pausedUntil = null;
    if (Object.keys(patch).length === 1) throw new UserError("No hay nada que cambiar.");
    const db = await getDb();
    await db.update(storePath(storeId), patch);
    await audit(admin.email!, storeId, "setStoreState", patch);
    done(store.slug);
    return undefined;
  });
}

const limitField = (label: string) =>
  z.string().trim().max(6, `${label} no válido.`).regex(/^\d*$/, `${label}: solo números enteros.`);

/** Límites especiales por tienda (vacío = el del plan). El servidor los aplica encima del plan. */
export async function setLimits(storeId: string, input: Record<string, unknown>): Promise<ActionResult> {
  return run(async () => {
    const admin = await requireAdminForAction({ fresh: true });
    const parsed = z.object({ products: limitField("Productos"), categories: limitField("Categorías"), imagesPerProduct: limitField("Fotos") }).safeParse(input);
    if (!parsed.success) throw new UserError(firstError(parsed.error));
    const store = await target(storeId);
    const caps = { products: 5000, categories: 1000, imagesPerProduct: 30 } as const;
    const limitOverrides: NonNullable<Store["limitOverrides"]> = {};
    for (const k of ["products", "categories", "imagesPerProduct"] as const) {
      const raw = parsed.data[k];
      if (!raw) continue;
      const n = Number(raw);
      if (n < 1 || n > caps[k]) throw new UserError(`El máximo permitido es ${caps[k]}.`);
      limitOverrides[k] = n;
    }
    const db = await getDb();
    await db.update(storePath(storeId), { limitOverrides: Object.keys(limitOverrides).length ? limitOverrides : null, updatedAt: Date.now() });
    await enforcePlanLimits(storeId, { restore: true });
    await audit(admin.email!, storeId, "setLimits", { ...limitOverrides });
    done(store.slug);
    return undefined;
  });
}

/** Asigna o quita el plan a la medida de una tienda (Galaxia). Con él la tienda usa planes y cobro aunque el cobro general siga apagado. */
export async function setCustomPlan(storeId: string, plan: "" | "galaxia"): Promise<ActionResult> {
  return run(async () => {
    const admin = await requireAdminForAction({ fresh: true });
    if (plan !== "" && plan !== "galaxia") throw new UserError("Plan no válido.");
    const store = await target(storeId);
    const db = await getDb();
    await db.update(storePath(storeId), { customPlan: plan || null, updatedAt: Date.now() });
    await enforcePlanLimits(storeId, { restore: true });
    await audit(admin.email!, storeId, "setCustomPlan", { plan: plan || null });
    done(store.slug);
    return undefined;
  });
}

/** Vuelve a leer tiendas y visitas ahora mismo (si no, el panel guarda los datos hasta 5 minutos para gastar menos lecturas). */
export async function refreshAdminData(): Promise<void> {
  await requireAdminForAction();
  revalidateTag(ADMIN_TAG);
  revalidatePath("/admin", "layout");
}

/** Tiendas que nunca se borran desde el panel (la tienda de demos de Amoxtli). */
const PROTECTED_SLUGS = ["amoxtli-store"];

export type AccountPreview = {
  uid: string;
  email: string;
  name: string | null;
  store: { name: string; slug: string; status: "draft" | "published"; products: number; categories: number; planName: string; subStatus: string; courtesy: boolean } | null;
  /** Si no es nulo, la cuenta no se puede borrar y este es el motivo. */
  blocked: string | null;
};

const emailSchema = z.string().trim().toLowerCase().email("Escribe un correo válido.").max(254);

/** Por qué una cuenta no se puede borrar desde aquí. */
function blockReason(adminUid: string, ref: { uid: string; email: string }, store: Store | null): string | null {
  if (ref.uid === adminUid || superAdminEmails().includes(ref.email)) return "Es una cuenta de superadmin: no se puede borrar desde el panel.";
  if (store && PROTECTED_SLUGS.includes(store.slug)) return "Es la tienda de Amoxtli (demos y publicidad): está protegida.";
  const sub = store?.subscription;
  if (sub && sub.status === "active" && !sub.courtesy) return "Tiene una suscripción de pago activa. Cancélala primero.";
  return null;
}

/** Muestra qué se borraría con un correo, sin borrar nada. */
export async function lookupAccount(email: string): Promise<ActionResult<AccountPreview>> {
  return run(async () => {
    const admin = await requireAdminForAction();
    const parsed = emailSchema.safeParse(email);
    if (!parsed.success) throw new UserError(firstError(parsed.error));
    const ref = await findAccountByEmail(parsed.data);
    if (!ref) throw new UserError("No hay ninguna cuenta con ese correo.");
    const store = await getStore(ref.uid);
    const sub = store?.subscription;
    return {
      uid: ref.uid,
      email: ref.email,
      name: ref.name,
      store: store
        ? { name: store.name, slug: store.slug, status: store.status, products: store.counts?.products ?? 0, categories: store.counts?.categories ?? 0, planName: sub?.planName ?? "Satélite", subStatus: sub?.status ?? "free", courtesy: !!sub?.courtesy }
        : null,
      blocked: blockReason(admin.uid, ref, store),
    };
  });
}

/**
 * Borra para siempre una cuenta: tienda, productos, categorías, fotos, estadísticas y el usuario.
 * Exige el código 2FA reciente y que se escriba el correo exacto. Queda anotado en el registro del admin.
 */
export async function deleteAccountAsAdmin(email: string, confirmEmail: string): Promise<ActionResult> {
  return run(async () => {
    const admin = await requireAdminForAction({ fresh: true });
    const parsed = emailSchema.safeParse(email);
    if (!parsed.success) throw new UserError(firstError(parsed.error));
    if (confirmEmail.trim().toLowerCase() !== parsed.data) throw new UserError("El correo de confirmación no coincide.");
    const ref = await findAccountByEmail(parsed.data);
    if (!ref) throw new UserError("No hay ninguna cuenta con ese correo.");
    const store = await getStore(ref.uid);
    const reason = blockReason(admin.uid, ref, store);
    if (reason) throw new UserError(reason);
    // El registro se escribe antes de borrar: si algo falla a medias, queda constancia de qué se intentó.
    await audit(admin.email!, ref.uid, "deleteAccount", { email: ref.email, name: store?.name ?? ref.name, slug: store?.slug ?? null, products: store?.counts?.products ?? 0 });
    await purgeAccount(ref.uid);
    revalidateTag(ADMIN_TAG);
    revalidatePath("/admin", "layout");
    return undefined;
  });
}
