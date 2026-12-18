import "server-only";
import Stripe from "stripe";
import { PLAN_NAME, type PlanId } from "@/lib/plan";
import type { BillingInterval } from "@/lib/plan-prices";

export type PaidPlan = Exclude<PlanId, "satelite" | "galaxia">;
/** Plan que puede resultar de un precio de Stripe: los de la página más el plan a la medida. */
export type MatchedPlan = PaidPlan | "galaxia";

/** Cliente de Stripe. Sin STRIPE_SECRET_KEY el cobro no está disponible (null). */
let client: Stripe | null | undefined;
export function getStripe(): Stripe | null {
  if (client !== undefined) return client;
  const key = (process.env.STRIPE_SECRET_KEY ?? "").trim();
  client = key ? new Stripe(key, { maxNetworkRetries: 2, appInfo: { name: "Space", url: "https://space.amoxtli.tech" } }) : null;
  return client;
}

/** Ids de precio por plan y periodo (variables de entorno; cambian si se abre otra cuenta de Stripe). */
export function priceIdFor(plan: PaidPlan, interval: BillingInterval = "monthly"): string | null {
  const e = process.env;
  const v =
    interval === "annual"
      ? plan === "cohete" ? e.STRIPE_PRICE_COHETE_ANUAL : e.STRIPE_PRICE_ESTACION_ANUAL
      : plan === "cohete" ? e.STRIPE_PRICE_COHETE : e.STRIPE_PRICE_ESTACION;
  return (v ?? "").trim() || null;
}

/** Precio del plan a la medida Galaxia (mensual, $797). */
export const galaxiaPriceId = (): string | null => (process.env.STRIPE_PRICE_GALAXIA ?? "").trim() || null;

/** Configuración del portal sin cambio de plan ni cancelación, para cuentas con plan a la medida. */
export const fixedPortalConfig = (): string | null => (process.env.STRIPE_PORTAL_CONFIG_FIXED ?? "").trim() || null;

/**
 * Plan y periodo a los que corresponde un id de precio de Stripe. El plan a la medida se reconoce por su id de precio o, si el id
 * no está en el entorno, por el metadato `plan=galaxia` del precio, y solo cuando la tienda tiene ese plan asignado (`allowCustom`).
 */
export function planForPrice(
  priceId: string | undefined | null,
  opts: { metadataPlan?: string | null; allowCustom?: boolean } = {}
): { plan: MatchedPlan; interval: BillingInterval } | null {
  if (!priceId) return null;
  if (opts.allowCustom && (priceId === galaxiaPriceId() || opts.metadataPlan === "galaxia")) return { plan: "galaxia", interval: "monthly" };
  for (const plan of ["cohete", "estacion"] as const) {
    for (const interval of ["monthly", "annual"] as const) {
      if (priceId === priceIdFor(plan, interval)) return { plan, interval };
    }
  }
  return null;
}

export const planLabel = (p: MatchedPlan) => PLAN_NAME[p];
