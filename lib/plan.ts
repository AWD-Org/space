export interface PlanLimits {
  products: number;
  imagesPerProduct: number;
  categories: number;
  /** Peso máximo de la foto original antes de comprimir (MB). */
  maxOriginalMB: number;
  /** Peso máximo que acepta el servidor ya comprimida (bytes). */
  maxStoredBytes: number;
  /** Días entre cambios de link. */
  slugChangeDays: number;
  statsDays: number;
}

export type PlanId = "satelite" | "cohete" | "estacion";

/** Nombres definitivos de los planes (los mismos que guarda `subscription.planName`). */
export const PLAN_NAME: Record<PlanId, string> = { satelite: "Satélite", cohete: "Cohete", estacion: "Estación" };

/** Plan gratis (Satélite). Se puede sobreescribir en Firestore: config/plan_free. */
export const FREE_PLAN: PlanLimits = {
  products: 50,
  imagesPerProduct: 5,
  categories: 10,
  maxOriginalMB: 30,
  maxStoredBytes: 900_000,
  slugChangeDays: 30,
  statsDays: 30,
};

/** Lo que cambia respecto al plan gratis en cada plan de pago. */
export const PLAN_LIMITS: Record<PlanId, Pick<PlanLimits, "products" | "categories" | "imagesPerProduct" | "statsDays">> = {
  satelite: { products: FREE_PLAN.products, categories: FREE_PLAN.categories, imagesPerProduct: FREE_PLAN.imagesPerProduct, statsDays: FREE_PLAN.statsDays },
  cohete: { products: 200, categories: 25, imagesPerProduct: 8, statsDays: 90 },
  estacion: { products: 500, categories: 50, imagesPerProduct: 10, statsDays: 365 },
};

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();

export function planIdFromName(name: string | undefined | null): PlanId {
  const n = norm(name ?? "");
  return n === "cohete" ? "cohete" : n === "estacion" ? "estacion" : "satelite";
}

interface PlanSource {
  subscription?: { planName: string; status: string; courtesy?: boolean } | null;
  limitOverrides?: { products?: number; categories?: number; imagesPerProduct?: number } | null;
}

/**
 * Plan vigente de una cuenta. Solo cuenta el plan de pago si la suscripción está activa, en prueba
 * o con pago pendiente (Stripe reintenta el cobro); cancelada o gratis vuelve a Satélite.
 */
export function effectivePlan(store: PlanSource): PlanId {
  const sub = store.subscription;
  if (!sub) return "satelite";
  if (sub.status === "active" || sub.status === "trial" || sub.status === "past_due") return planIdFromName(sub.planName);
  return "satelite";
}

/** Límites de una cuenta: los del plan vigente, y encima los especiales del superadmin si existen. */
export function limitsFor(base: PlanLimits, store: PlanSource): PlanLimits {
  const plan = effectivePlan(store);
  const paid = plan === "satelite" ? {} : PLAN_LIMITS[plan];
  const o = store.limitOverrides ?? {};
  return {
    ...base,
    ...paid,
    ...(o.products ? { products: o.products } : {}),
    ...(o.categories ? { categories: o.categories } : {}),
    ...(o.imagesPerProduct ? { imagesPerProduct: o.imagesPerProduct } : {}),
  };
}

/** Productos que cuentan contra el límite del plan: todos menos los que quedaron fuera del plan. */
export function activeProducts(counts?: { products?: number; locked?: number } | null): number {
  return Math.max(0, (counts?.products ?? 0) - (counts?.locked ?? 0));
}

export interface UpgradeInfo {
  name: string;
  products: number;
  categories: number;
  imagesPerProduct: number;
  statsDays: number;
}

/** El siguiente plan de pago al que puede subir una cuenta (null si ya está en el más alto). */
export function upgradeFor(plan: PlanId): UpgradeInfo | null {
  const next: PlanId | null = plan === "satelite" ? "cohete" : plan === "cohete" ? "estacion" : null;
  return next ? { name: PLAN_NAME[next], ...PLAN_LIMITS[next] } : null;
}
