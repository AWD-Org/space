import "server-only";
import { getDb } from "@/lib/db";
import { categoriesPath, getLimits, productsPath, storePath } from "@/lib/data/queries";
import { limitsFor } from "@/lib/plan";
import { refreshStore } from "@/lib/actions/helpers";
import type { Category, Product, Store } from "@/lib/types";

export interface EnforceResult {
  locked: number;
  unlocked: number;
  /** Productos activos (dentro del plan) al terminar. */
  active: number;
  categoriesLocked: number;
  categoriesUnlocked: number;
  /** Categorías activas (dentro del plan) al terminar. */
  activeCategories: number;
}

/**
 * Ajusta los productos y las categorías al plan vigente de la tienda.
 * - Si hay más activos que el límite, deja fuera de plan el excedente: primero los ocultos y luego los más nuevos.
 *   Nada se borra: los productos quedan guardados y vuelven cuando hay lugar o se mejora el plan.
 * - Con `restore`, si ahora cabe más (mejoró el plan o subió un límite), regresa los más antiguos que quepan.
 * - Las categorías siguen la misma regla: el excedente son las últimas de la lista y vuelven en orden cuando hay lugar.
 *   Sus productos no se tocan: se muestran sin categoría mientras la categoría esté fuera del plan.
 */
export async function enforcePlanLimits(uid: string, opts: { restore?: boolean } = {}): Promise<EnforceResult> {
  const db = await getDb();
  const store = await db.get<Store>(storePath(uid));
  if (!store) return { locked: 0, unlocked: 0, active: 0, categoriesLocked: 0, categoriesUnlocked: 0, activeCategories: 0 };
  const limits = limitsFor(await getLimits(), store);
  const max = limits.products;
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

  const categories = (await db.list<Category>(categoriesPath(uid), { orderBy: ["order", "asc"] }));
  const catActive = categories.filter((c) => !c.planLocked);
  const catLockedNow = categories.filter((c) => c.planLocked);
  const maxCats = limits.categories;
  let catLocked = 0;
  let catUnlocked = 0;
  if (catActive.length > maxCats) {
    for (const c of catActive.slice(maxCats)) {
      updates.push({ path: `${categoriesPath(uid)}/${c.id}`, data: { planLocked: true } });
      catLocked++;
    }
  } else if (opts.restore && catLockedNow.length > 0 && catActive.length < maxCats) {
    for (const c of catLockedNow.slice(0, maxCats - catActive.length)) {
      updates.push({ path: `${categoriesPath(uid)}/${c.id}`, data: { planLocked: false } });
      catUnlocked++;
    }
  }
  const catTotalLocked = catLockedNow.length + catLocked - catUnlocked;

  const countsChanged =
    (store.counts?.locked ?? 0) !== totalLocked ||
    (store.counts?.products ?? 0) !== products.length ||
    (store.counts?.categoriesLocked ?? 0) !== catTotalLocked ||
    (store.counts?.categories ?? 0) !== categories.length;
  if (updates.length > 0 || countsChanged) {
    await db.batchUpdate(updates);
    await db.update(storePath(uid), {
      "counts.locked": totalLocked,
      "counts.products": products.length,
      "counts.categoriesLocked": catTotalLocked,
      "counts.categories": categories.length,
      updatedAt: now,
    });
    refreshStore(store.slug);
  }
  return {
    locked,
    unlocked,
    active: products.length - totalLocked,
    categoriesLocked: catLocked,
    categoriesUnlocked: catUnlocked,
    activeCategories: categories.length - catTotalLocked,
  };
}
