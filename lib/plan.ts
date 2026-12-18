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

export type PlanId = "satelite" | "cohete" | "estacion" | "galaxia";

/** Nombres definitivos de los planes (los mismos que guarda `subscription.planName`). */
export const PLAN_NAME: Record<PlanId, string> = { satelite: "Satélite", cohete: "Cohete", estacion: "Estación", galaxia: "Galaxia" };

/**
 * Cobro de planes abierto a todos (NEXT_PUBLIC_BILLING_ENABLED=true). Mientras esté apagado, solo las tiendas con plan a la medida
 * (`customPlan`) ven y usan planes; el resto se comporta como antes de los planes (límites «legacy» y sin avisos de plan).
 */
const BILLING_ON = process.env.NEXT_PUBLIC_BILLING_ENABLED === "true";

/** Límites del plan gratis antes de que existieran los planes de pago. */
const LEGACY_FREE_PLAN: PlanLimits = {
  products: 200,
  imagesPerProduct: 10,
  categories: 25,
  maxOriginalMB: 30,
  maxStoredBytes: 900_000,
  slugChangeDays: 30,
  statsDays: 30,
};

/** Plan gratis (Satélite) con los planes de pago abiertos. */
const PLANS_FREE_PLAN: PlanLimits = { ...LEGACY_FREE_PLAN, products: 50, imagesPerProduct: 5, categories: 10 };

/** Plan gratis vigente. Se puede sobreescribir en Firestore: config/plan_free. */
export const FREE_PLAN: PlanLimits = BILLING_ON ? PLANS_FREE_PLAN : LEGACY_FREE_PLAN;

/** Lo que cambia respecto al plan gratis en cada plan de pago. */
export const PLAN_LIMITS: Record<PlanId, Pick<PlanLimits, "products" | "categories" | "imagesPerProduct" | "statsDays">> = {
  satelite: { products: FREE_PLAN.products, categories: FREE_PLAN.categories, imagesPerProduct: FREE_PLAN.imagesPerProduct, statsDays: FREE_PLAN.statsDays },
  cohete: { products: 200, categories: 25, imagesPerProduct: 8, statsDays: 90 },
  estacion: { products: 500, categories: 50, imagesPerProduct: 10, statsDays: 365 },
  /** Plan a la medida (contrato anual). No se vende en la página: solo lo tienen las tiendas con `customPlan`. */
  galaxia: { products: 1500, categories: 50, imagesPerProduct: 10, statsDays: 365 },
};

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();

export function planIdFromName(name: string | undefined | null): PlanId {
  const n = norm(name ?? "");
  return n === "cohete" ? "cohete" : n === "estacion" ? "estacion" : n === "galaxia" ? "galaxia" : "satelite";
}

/** Días que se conserva el plan de pago con el cobro pendiente, mientras Stripe reintenta. Después baja a Satélite hasta que se pague. */
export const PAST_DUE_GRACE_DAYS = 10;
const DAY_MS = 86_400_000;

interface PlanSource {
  subscription?: { planName: string; status: string; courtesy?: boolean; pastDueSince?: number; updatedAt?: number } | null;
  limitOverrides?: { products?: number; categories?: number; imagesPerProduct?: number } | null;
  /** Plan a la medida asignado por el superadmin. Con él la tienda usa planes aunque el cobro general siga apagado. */
  customPlan?: string | null;
}

/** ¿Esta tienda usa planes? Todas con el cobro abierto; si no, solo las que tienen plan a la medida. */
export function plansEnabled(store: { customPlan?: string | null } | null | undefined): boolean {
  return BILLING_ON || store?.customPlan === "galaxia";
}

/** Fecha (ms) en que termina la gracia de una cuenta con pago pendiente. */
export function pastDueDeadline(sub: { pastDueSince?: number; updatedAt?: number }): number {
  return (sub.pastDueSince ?? sub.updatedAt ?? Date.now()) + PAST_DUE_GRACE_DAYS * DAY_MS;
}

/**
 * Plan vigente de una cuenta. El plan de pago cuenta si la suscripción está activa o en prueba, o con pago
 * pendiente dentro de los días de gracia (Stripe reintenta el cobro). Cancelada, gratis o con la gracia vencida vuelve a Satélite.
 * Las cuentas de cortesía no cobran, así que nunca caducan.
 */
export function effectivePlan(store: PlanSource, now: number = Date.now()): PlanId {
  const sub = store.subscription;
  if (!sub || !plansEnabled(store)) return "satelite";
  if (sub.status === "active" || sub.status === "trial") return planIdFromName(sub.planName);
  if (sub.status === "past_due" && (sub.courtesy || now < pastDueDeadline(sub))) return planIdFromName(sub.planName);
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

/** Categorías que cuentan contra el límite del plan: todas menos las que quedaron fuera del plan. */
export function activeCategories(counts?: { categories?: number; categoriesLocked?: number } | null): number {
  return Math.max(0, (counts?.categories ?? 0) - (counts?.categoriesLocked ?? 0));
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

/** Aviso de mejora de plan de una tienda: ninguno si no usa planes o si su plan es a la medida (no cambia de plan). */
export function upgradeForStore(store: PlanSource | null | undefined): UpgradeInfo | null {
  if (!store || !plansEnabled(store) || store.customPlan) return null;
  return upgradeFor(effectivePlan(store));
}
