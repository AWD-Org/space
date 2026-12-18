import type { PlanId } from "@/lib/plan";

export type BillingInterval = "monthly" | "annual";
/** Planes de pago que se venden en la página (el plan a la medida no tiene precio de lista). */
export type PaidPlanId = Exclude<PlanId, "satelite" | "galaxia">;

/** Precio mensual en centavos MXN (IVA incluido). */
export const MONTHLY_CENTS: Record<PaidPlanId, number> = { cohete: 14_900, estacion: 34_900 };

/** Precio anual en centavos MXN: 17% menos que pagar 12 meses, casi dos meses gratis. */
export const ANNUAL_CENTS: Record<PaidPlanId, number> = { cohete: 148_400, estacion: 347_400 };

export const priceCents = (plan: PaidPlanId, interval: BillingInterval) => (interval === "annual" ? ANNUAL_CENTS[plan] : MONTHLY_CENTS[plan]);

/** Lo que se ahorra al pagar el año completo, en pesos. */
export const annualSavingsPesos = (plan: PaidPlanId) => Math.round((MONTHLY_CENTS[plan] * 12 - ANNUAL_CENTS[plan]) / 100);

/** Lo que equivale al mes el pago anual, en pesos redondeados. */
export const annualPerMonthPesos = (plan: PaidPlanId) => Math.round(ANNUAL_CENTS[plan] / 12 / 100);

const nf = new Intl.NumberFormat("es-MX");
export const pesos = (n: number) => `$${nf.format(n)}`;
export const centsToPesos = (cents: number) => pesos(Math.round(cents / 100));

export function isInterval(v: unknown): v is BillingInterval {
  return v === "monthly" || v === "annual";
}
