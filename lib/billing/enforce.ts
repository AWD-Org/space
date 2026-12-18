import "server-only";
import { getDb } from "@/lib/db";
import { getLimits, productsPath, storePath } from "@/lib/data/queries";
import { limitsFor } from "@/lib/plan";
import { refreshStore } from "@/lib/actions/helpers";
import type { Product, Store } from "@/lib/types";

export interface EnforceResult {
  locked: number;
  unlocked: number;
  /** Productos activos (dentro del plan) al terminar. */
  active: number;
}

/**
 * Ajusta los productos al plan vigente de la tienda.
 * - Si hay más activos que el límite, deja fuera de plan el excedente: primero los ocultos y luego los más nuevos.
 *   Nada se borra: los productos quedan guardados y vuelven cuando hay lugar o se mejora el plan.
 * - Con `restore`, si ahora cabe más (mejoró el plan o subió un límite), regresa los más antiguos que quepan.
 */
export async function enforcePlanLimits(uid: string, opts: { restore?: boolean } = {}): Promise<EnforceResult> {
  const db = await getDb();
  const store = await db.get<Store>(storePath(uid));
  if (!store) return { locked: 0, unlocked: 0, active: 0 };
  const max = limitsFor(await getLimits(), store).products;
  const products = await db.list<Product>(productsPath(uid));
  const active = products.filter((p) => !p.planLocked);
  const lockedNow = products.filter((p) => p.planLocked);
  const now = Date.now();
  const updates: { path: string; data: Record<string, unknown> }[] = [];
  let locked = 0;
  let unlocked = 0;

  if (active.length > max) {
    const order = [...active].sort((a, b) => Number(a.visible) - Number(b.visible) || b.createdAt - a.createdAt);
    for (const p of order.slice(0, active.length - max)) {
      updates.push({ path: `${productsPath(uid)}/${p.id}`, data: { planLocked: true, updatedAt: now } });
      locked++;
    }
  } else if (opts.restore && lockedNow.length > 0 && active.length < max) {
    const back = [...lockedNow].sort((a, b) => a.createdAt - b.createdAt).slice(0, max - active.length);
    for (const p of back) {
      updates.push({ path: `${productsPath(uid)}/${p.id}`, data: { planLocked: false, updatedAt: now } });
      unlocked++;
    }
  }

  const totalLocked = lockedNow.length + locked - unlocked;
  if (updates.length > 0 || (store.counts?.locked ?? 0) !== totalLocked || (store.counts?.products ?? 0) !== products.length) {
    await db.batchUpdate(updates);
    await db.update(storePath(uid), { "counts.locked": totalLocked, "counts.products": products.length, updatedAt: now });
    refreshStore(store.slug);
  }
  return { locked, unlocked, active: products.length - totalLocked };
}
