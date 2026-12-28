import "server-only";
import { getStripe } from "@/lib/billing/stripe";
import { getDb } from "@/lib/db";
import { isLocalMode } from "@/lib/env";
import { superAdminEmails } from "@/lib/admin";
import { categoriesPath, getStore, listProducts, productsPath, salesPath, slugPath, statsPath, storePath } from "@/lib/data/queries";
import { removeAllUserImages, removeImages } from "@/lib/storage/server";
import type { Store } from "@/lib/types";
import { refreshStore, UserError } from "@/lib/actions/helpers";

/** Tiendas que nunca se borran desde el panel (la tienda de demos de Amoxtli). */
export const PROTECTED_SLUGS = ["amoxtli-store"];

/** Por qué una cuenta no se puede borrar desde el panel (o null si se puede). */
export function deleteBlockReason(adminUid: string, ref: { uid: string; email: string }, store: Store | null): string | null {
  if (ref.uid === adminUid || superAdminEmails().includes(ref.email.toLowerCase())) return "Es una cuenta de superadmin: no se puede eliminar desde el panel.";
  if (store && PROTECTED_SLUGS.includes(store.slug)) return "Es la tienda de Amoxtli (demos y publicidad): está protegida.";
  const sub = store?.subscription;
  if (sub && sub.status === "active" && !sub.courtesy) return "Tiene una suscripción de pago activa. Cancélala primero.";
  return null;
}

/**
 * Borra para siempre la cuenta: tienda, productos, categorías, estadísticas, ventas, imágenes y el usuario.
 * No valida quién lo pide: quien la llame debe haber comprobado permisos y protecciones.
 */
export async function purgeAccount(uid: string): Promise<void> {
  const db = await getDb();
  const store = await getStore(uid);
  // Una suscripción de pago se cancela antes de borrar nada: si no, Stripe seguiría cobrando una cuenta que ya no existe.
  const stripeSubId = store?.subscription?.stripeSubscriptionId;
  if (stripeSubId) {
    const stripe = getStripe();
    if (stripe) {
      try {
        await stripe.subscriptions.cancel(stripeSubId);
      } catch (e) {
        const code = (e as { code?: string; statusCode?: number })?.code;
        // Ya cancelada o inexistente en Stripe: no hay nada que cobrar. Cualquier otro error detiene el borrado.
        if (code !== "resource_missing") {
          console.error("[purge account] no se pudo cancelar la suscripción:", e instanceof Error ? e.message : e);
          throw new UserError("No se pudo cancelar la suscripción en Stripe. No se borró nada.");
        }
      }
    } else if (!isLocalMode) {
      throw new UserError("Stripe no está disponible para cancelar la suscripción. No se borró nada.");
    }
  }
  if (store) {
    const products = await listProducts(uid);
    const paths = [...products.flatMap((p) => p.images.map((i) => i.path)), ...(store.logo ? [store.logo.path] : [])];
    await removeImages(paths);
    await removeAllUserImages(uid);
    const [cats, stats, sales] = await Promise.all([db.list<{ id: string }>(categoriesPath(uid)), db.list<{ id: string }>(statsPath(uid)), db.list<{ id: string }>(salesPath(uid))]);
    await Promise.all([
      ...products.map((p) => db.delete(`${productsPath(uid)}/${p.id}`)),
      ...cats.map((c) => db.delete(`${categoriesPath(uid)}/${c.id}`)),
      ...stats.map((s) => db.delete(`${statsPath(uid)}/${s.id}`)),
      ...sales.map((s) => db.delete(`${salesPath(uid)}/${s.id}`)),
    ]);
    await db.delete(slugPath(store.slug));
    await db.delete(storePath(uid));
    refreshStore(store.slug);
  }
  if (!isLocalMode) {
    const { adminAuth } = await import("@/lib/firebase/admin");
    await adminAuth().deleteUser(uid).catch((e: { code?: string }) => {
      if (e?.code !== "auth/user-not-found") throw e;
    });
  }
}
