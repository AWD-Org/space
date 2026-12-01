import "server-only";
import Stripe from "stripe";
import { PLAN_NAME, type PlanId } from "@/lib/plan";

export type PaidPlan = Exclude<PlanId, "satelite">;

/** Cliente de Stripe. Sin STRIPE_SECRET_KEY el cobro no está disponible (null). */
let client: Stripe | null | undefined;
export function getStripe(): Stripe | null {
  if (client !== undefined) return client;
  const key = (process.env.STRIPE_SECRET_KEY ?? "").trim();
  client = key ? new Stripe(key, { maxNetworkRetries: 2, appInfo: { name: "Space", url: "https://space.amoxtli.tech" } }) : null;
  return client;
}

/** Ids de precio por plan (variables de entorno; cambian si se abre otra cuenta de Stripe). */
export function priceIdFor(plan: PaidPlan): string | null {
  const v = plan === "cohete" ? process.env.STRIPE_PRICE_COHETE : process.env.STRIPE_PRICE_ESTACION;
  return (v ?? "").trim() || null;
}

/** Plan al que corresponde un id de precio de Stripe. */
export function planForPrice(priceId: string | undefined | null): PaidPlan | null {
  if (!priceId) return null;
  if (priceId === priceIdFor("cohete")) return "cohete";
  if (priceId === priceIdFor("estacion")) return "estacion";
  return null;
}

export const PLAN_PRICE_CENTS: Record<PaidPlan, number> = { cohete: 14_900, estacion: 34_900 };
export const planLabel = (p: PaidPlan) => PLAN_NAME[p];
