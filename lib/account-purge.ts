import "server-only";
import { getStripe } from "@/lib/billing/stripe";
import { getDb } from "@/lib/db";
import { isLocalMode } from "@/lib/env";
import { categoriesPath, getStore, listProducts, productsPath, salesPath, slugPath, statsPath, storePath } from "@/lib/data/queries";
import { removeAllUserImages, removeImages } from "@/lib/storage/server";
import type { Store } from "@/lib/types";
import { refreshStore, UserError } from "@/lib/actions/helpers";

export type AccountRef = { uid: string; email: string; name: string | null };

/** Busca una cuenta por correo. Con Firebase, en Authentication; en modo local, entre las tiendas. */
export async function findAccountByEmail(email: string): Promise<AccountRef | null> {
  const e = email.trim().toLowerCase();
  if (!isLocalMode) {
    const { adminAuth } = await import("@/lib/firebase/admin");
    try {
      const u = await adminAuth().getUserByEmail(e);
      return { uid: u.uid, email: (u.email ?? e).toLowerCase(), name: u.displayName ?? null };
    } catch (err) {
      if ((err as { code?: string })?.code === "auth/user-not-found") return null;
      throw err;
    }
  }
  const db = await getDb();
  const stores = await db.list<Store>("stores", { limit: 2000 });
  const s = stores.find((x) => (x.ownerEmail ?? "").toLowerCase() === e);
  return s ? { uid: s.id, email: e, name: s.name } : null;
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
