import "server-only";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { getDb } from "@/lib/db";
import { effectivePlan, FREE_PLAN, limitsFor, type PlanLimits } from "@/lib/plan";
import { todayKey } from "@/lib/format";
import type { Category, DayStats, Product, Sale, Store } from "@/lib/types";
import { withOptions } from "@/lib/options";

export const storePath = (uid: string) => `stores/${uid}`;
export const productsPath = (uid: string) => `stores/${uid}/products`;
export const categoriesPath = (uid: string) => `stores/${uid}/categories`;
export const statsPath = (uid: string) => `stores/${uid}/stats`;
export const salesPath = (uid: string) => `stores/${uid}/sales`;
export const slugPath = (slug: string) => `slugs/${slug}`;

export const catalogTag = (slug: string) => `catalog-${slug}`;

export async function getStore(uid: string) {
  const db = await getDb();
  return db.get<Store>(storePath(uid));
}

/** Para renderizar páginas del panel: layout y página comparten una sola lectura por petición. No usar en acciones que escriben. */
export const getStoreForView = cache((uid: string) => getStore(uid));

/** Productos por id (sin leer todo el catálogo). Devuelve solo los que existen. */
export async function getProductsByIds(uid: string, ids: string[]) {
  const db = await getDb();
  const rows = await Promise.all(ids.map((id) => db.get<Product>(`${productsPath(uid)}/${id}`)));
  return rows.filter((p): p is NonNullable<typeof p> => Boolean(p)).map(withOptions);
}

/** Los más vistos que todavía existen, leyendo solo los ids necesarios. */
export async function topViewedProducts(uid: string, views: Map<string, number>, n: number) {
  const ranked = [...views.entries()].sort((a, b) => b[1] - a[1]).slice(0, n * 2);
  const found = new Map((await getProductsByIds(uid, ranked.map(([id]) => id))).map((p) => [p.id, p]));
  return ranked.filter(([id]) => found.has(id)).slice(0, n).map(([id, count]) => ({ product: found.get(id)!, n: count }));
}

export async function hasVisibleProduct(uid: string) {
  const db = await getDb();
  return (await db.list<Product>(productsPath(uid), { where: [["visible", "==", true]] })).some((p) => !p.planLocked);
}

export async function listProducts(uid: string) {
  const db = await getDb();
  return (await db.list<Product>(productsPath(uid), { orderBy: ["order", "asc"] })).map(withOptions);
}

export async function getProduct(uid: string, id: string) {
  const db = await getDb();
  const p = await db.get<Product>(`${productsPath(uid)}/${id}`);
  return p ? withOptions(p) : p;
}

export async function listCategories(uid: string) {
  const db = await getDb();
  return db.list<Category>(categoriesPath(uid), { orderBy: ["order", "asc"] });
}

export const getLimits = unstable_cache(
  async (): Promise<PlanLimits> => {
    try {
      const db = await getDb();
      const override = await db.get<Partial<PlanLimits>>("config/plan_free");
      if (!override) return FREE_PLAN;
      const { id: _id, ...rest } = override as Partial<PlanLimits> & { id: string };
      return { ...FREE_PLAN, ...rest };
    } catch {
      return FREE_PLAN;
    }
  },
  ["plan-free"],
  { revalidate: 600, tags: ["plan"] }
);

/** Campos de la tienda que no se mandan al navegador de quien visita el catálogo (el dueño, su plan y sus datos de cobro). */
type PrivateStoreFields = "ownerId" | "ownerEmail" | "subscription" | "limitOverrides" | "customPlan" | "tutorial" | "counts" | "slugChangedAt";

export interface PublicCatalog {
  store: Omit<Store, PrivateStoreFields>;
  categories: Category[];
  products: Product[];
}

async function loadCatalogBySlug(slug: string, includeDraft: boolean): Promise<PublicCatalog | null> {
  const db = await getDb();
  const ref = await db.get<{ storeId: string }>(slugPath(slug));
  if (!ref) return null;
  const store = await db.get<Store>(storePath(ref.storeId));
  if (!store || (store.status !== "published" && !includeDraft)) return null;
  const [categories, products] = await Promise.all([
    db.list<Category>(categoriesPath(store.id), { orderBy: ["order", "asc"] }),
    db.list<Product>(productsPath(store.id), { orderBy: ["order", "asc"] }),
  ]);
  // Lo que el plan ya no cubre no se muestra: los productos fuera de plan y las fotos que pasan del tope.
  const maxImages = limitsFor(await getLimits(), store).imagesPerProduct;
  // Las categorías fuera del plan tampoco se muestran: sus productos aparecen sin categoría hasta que vuelvan.
  const lockedCats = new Set(categories.filter((c) => c.planLocked).map((c) => c.id));
  const shown = products
    .filter((p) => p.visible && !p.planLocked)
    .map((p) => withOptions({ ...p, categoryId: p.categoryId && lockedCats.has(p.categoryId) ? null : p.categoryId, images: p.images.slice(0, maxImages) }));
  // La tarjeta de Space solo se puede ocultar con un plan de pago vigente; con el gratis siempre se ve.
  const hideSpaceCard = Boolean(store.hideSpaceCard) && effectivePlan(store) !== "satelite";
  // Al navegador solo llega lo que el catálogo necesita: nunca el correo del dueño, su suscripción ni los ids de Stripe.
  const { ownerId: _o, ownerEmail: _e, subscription: _s, limitOverrides: _l, customPlan: _c, tutorial: _t, counts: _n, slugChangedAt: _g, ...publicStore } = store;
  return { store: { ...publicStore, hideSpaceCard }, categories: categories.filter((c) => !c.planLocked), products: shown };
}

/**
 * La pausa se evalúa al leer, no al guardar en caché: así la tienda vuelve a tomar pedidos en cuanto
 * vence la pausa, sin esperar a que la caché se renueve (hasta una hora después).
 */
function applyPause(catalog: PublicCatalog | null): PublicCatalog | null {
  if (!catalog) return catalog;
  const paused = typeof catalog.store.pausedUntil === "number" && catalog.store.pausedUntil > Date.now();
  return paused ? { ...catalog, store: { ...catalog.store, isOpen: false } } : catalog;
}

/** Catálogo publicado, en caché hasta que el vendedor cambie algo. */
export function getPublicCatalog(slug: string) {
  return unstable_cache(() => loadCatalogBySlug(slug, false), ["catalog", slug], {
    tags: [catalogTag(slug)],
    revalidate: 3600,
  })().then(applyPause);
}

/** Vista del dueño: incluye borradores y no usa caché. */
export function getOwnerCatalog(slug: string) {
  return loadCatalogBySlug(slug, true).then(applyPause);
}

export async function getStats(uid: string, days: number) {
  const db = await getDb();
  const since = todayKey(new Date(Date.now() - (days - 1) * 86_400_000));
  return db.list<DayStats>(statsPath(uid), { where: [["date", ">=", since]], orderBy: ["date", "asc"] });
}

/** Ventas registradas en los últimos N días, de la más reciente a la más antigua. */
export async function getSales(uid: string, days: number) {
  const db = await getDb();
  const since = Date.now() - days * 86_400_000;
  return db.list<Sale>(salesPath(uid), { where: [["at", ">=", since]], orderBy: ["at", "desc"] });
}
