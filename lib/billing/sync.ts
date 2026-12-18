import "server-only";
import type Stripe from "stripe";
import { getDb } from "@/lib/db";
import { storePath } from "@/lib/data/queries";
import { refreshStore } from "@/lib/actions/helpers";
import type { Store, Subscription, SubscriptionStatus } from "@/lib/types";
import { PLAN_NAME } from "@/lib/plan";
import { enforcePlanLimits } from "./enforce";
import { priceCents } from "@/lib/plan-prices";
import { planForPrice } from "./stripe";

function statusOf(s: Stripe.Subscription.Status): SubscriptionStatus {
  if (s === "active") return "active";
  if (s === "trialing") return "trial";
  if (s === "past_due") return "past_due";
  return "canceled"; // canceled, unpaid (Stripe ya agotó los reintentos), incomplete, incomplete_expired, paused
}

/**
 * Copia el estado de una suscripción de Stripe a la tienda. Stripe es la fuente de verdad:
 * siempre se llama con la suscripción recién leída, no con el contenido del evento (los eventos pueden llegar desordenados).
 * Las cuentas de cortesía puestas a mano por el superadmin no se tocan.
 */
export async function syncSubscription(sub: Stripe.Subscription, uidHint?: string | null): Promise<"synced" | "ignored"> {
  const uid = (sub.metadata?.uid || uidHint || "").trim();
  if (!uid) return "ignored";
  const db = await getDb();
  const store = await db.get<Store>(storePath(uid));
  if (!store) return "ignored";
  if (store.subscription?.courtesy) return "ignored";
  // Otra suscripción ya vigente en la cuenta: no se pisa con eventos de una anterior.
  const current = store.subscription?.stripeSubscriptionId;
  if (current && current !== sub.id && statusOf(sub.status) === "canceled") return "ignored";

  const item = sub.items.data[0];
  const match = planForPrice(item?.price.id, { metadataPlan: item?.price.metadata?.plan, allowCustom: store.customPlan === "galaxia" });
  if (!match) return "ignored";
  const { plan, interval } = match;
  const periodEnd = (item as unknown as { current_period_end?: number })?.current_period_end ?? (sub as unknown as { current_period_end?: number }).current_period_end;
  const customer = typeof sub.customer === "string" ? sub.customer : sub.customer.id;
  const status = statusOf(sub.status);
  const prev = store.subscription;
  // Con el cobro pendiente, la gracia corre desde la primera vez que se vio así; los eventos repetidos no la reinician.
  const pastDueSince = status === "past_due" ? (prev?.status === "past_due" && prev.pastDueSince ? prev.pastDueSince : Date.now()) : undefined;
  const next: Subscription = {
    planName: PLAN_NAME[plan],
    status,
    renewsAt: periodEnd ? periodEnd * 1000 : null,
    amountCents: item?.price.unit_amount ?? (plan === "galaxia" ? 79_700 : priceCents(plan, interval)),
    note: "Cobro con Stripe",
    billing: interval,
    stripeCustomerId: customer,
    stripeSubscriptionId: sub.id,
    cancelAtPeriodEnd: sub.cancel_at_period_end,
    ...(pastDueSince ? { pastDueSince } : {}),
    updatedAt: Date.now(),
  };
  await db.update(storePath(uid), { subscription: next });
  // Si el plan cambió (subió, bajó o se canceló) los productos se ajustan a lo que cubre ahora.
  await enforcePlanLimits(uid, { restore: true });
  refreshStore(store.slug);
  return "synced";
}
