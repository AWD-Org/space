import { NextResponse, type NextRequest } from "next/server";
import type Stripe from "stripe";
import { getStripe } from "@/lib/billing/stripe";
import { syncSubscription } from "@/lib/billing/sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EVENTS = new Set([
  "checkout.session.completed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "invoice.paid",
  "invoice.payment_failed",
]);

/**
 * Webhook de Stripe. Verifica la firma sobre el cuerpo crudo, vuelve a leer la suscripción en Stripe
 * (fuente de verdad) y la copia a la tienda. Un error al guardar responde 500 para que Stripe reintente.
 */
export async function POST(req: NextRequest) {
  const stripe = getStripe();
  const secret = (process.env.STRIPE_WEBHOOK_SECRET ?? "").trim();
  if (!stripe || !secret) return NextResponse.json({ ok: false }, { status: 503 });

  const signature = req.headers.get("stripe-signature");
  if (!signature) return NextResponse.json({ ok: false }, { status: 400 });
  const raw = await req.text();

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(raw, signature, secret);
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  if (!EVENTS.has(event.type)) return NextResponse.json({ ok: true, ignored: true });

  try {
    let subId: string | null = null;
    let uid: string | null = null;
    const obj = event.data.object as unknown as Record<string, unknown>;
    if (event.type === "checkout.session.completed") {
      const s = event.data.object as Stripe.Checkout.Session;
      if (s.mode !== "subscription") return NextResponse.json({ ok: true, ignored: true });
      subId = typeof s.subscription === "string" ? s.subscription : s.subscription?.id ?? null;
      uid = s.client_reference_id ?? s.metadata?.uid ?? null;
    } else if (event.type.startsWith("invoice.")) {
      const inv = obj as { subscription?: string | { id: string } | null; parent?: { subscription_details?: { subscription?: string } } };
      const s = inv.subscription ?? inv.parent?.subscription_details?.subscription ?? null;
      subId = typeof s === "string" ? s : s?.id ?? null;
    } else {
      subId = (event.data.object as Stripe.Subscription).id;
    }
    if (!subId) return NextResponse.json({ ok: true, ignored: true });

    const sub = await stripe.subscriptions.retrieve(subId);
    const result = await syncSubscription(sub, uid);
    return NextResponse.json({ ok: true, result });
  } catch (e) {
    console.error("[billing webhook]", event.type, e instanceof Error ? e.message : e);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
