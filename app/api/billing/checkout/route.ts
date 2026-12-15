import { NextResponse, type NextRequest } from "next/server";
import { BILLING_ENABLED, SITE_URL } from "@/lib/env";
import { getSessionUser } from "@/lib/auth/session";
import { getStore } from "@/lib/data/queries";
import { clientIp, rateLimited } from "@/lib/rate-limit";
import { getStripe, priceIdFor, type PaidPlan } from "@/lib/billing/stripe";
import { isInterval, type BillingInterval } from "@/lib/plan-prices";

export const runtime = "nodejs";

const err = (error: string, status: number) => NextResponse.json({ ok: false, error }, { status, headers: { "Cache-Control": "no-store" } });

/** Crea la sesión de pago de Stripe para pasar a Cohete o Estación, mensual o anual. Responde { ok, url }. */
export async function POST(req: NextRequest) {
  if (!BILLING_ENABLED) return err("El cobro todavía no está disponible.", 503);
  const user = await getSessionUser();
  if (!user) return err("Tu sesión terminó. Vuelve a entrar.", 401);
  if (user.emailVerified === false) return err("Confirma tu correo antes de contratar un plan.", 403);
  if (rateLimited(`checkout:${user.uid}:${clientIp(req)}`, 8, 60_000)) return err("Demasiados intentos. Espera un momento.", 429);

  const body = (await req.json().catch(() => null)) as { plan?: unknown; interval?: unknown } | null;
  const plan = body?.plan === "cohete" || body?.plan === "estacion" ? (body.plan as PaidPlan) : null;
  if (!plan) return err("Elige un plan válido.", 400);
  if (body?.interval !== undefined && !isInterval(body.interval)) return err("Elige un periodo de pago válido.", 400);
  const interval: BillingInterval = body?.interval === "annual" ? "annual" : "monthly";

  const stripe = getStripe();
  const price = priceIdFor(plan, interval);
  if (!stripe || !price) return err(interval === "annual" && stripe ? "El pago anual todavía no está disponible." : "El cobro todavía no está configurado.", 503);

  const store = await getStore(user.uid);
  if (!store) return err("Primero crea tu catálogo.", 409);
  const sub = store.subscription;
  if (sub?.courtesy) return err("Tu cuenta tiene un plan de cortesía. Escríbenos si quieres cambiarlo.", 409);
  if (sub?.stripeSubscriptionId && (sub.status === "active" || sub.status === "trial" || sub.status === "past_due")) {
    return err("Ya tienes una suscripción. Para cambiarla usa «Administrar suscripción».", 409);
  }

  try {
    // Si Stripe ya tiene una suscripción vigente de este cliente que la tienda aún no refleja (webhook pendiente o doble clic), no se abre otro cobro.
    if (sub?.stripeCustomerId) {
      const live = await stripe.subscriptions.list({ customer: sub.stripeCustomerId, status: "all", limit: 10 });
      if (live.data.some((x) => x.status === "active" || x.status === "trialing" || x.status === "past_due" || x.status === "unpaid")) {
        return err("Ya tienes una suscripción. Para cambiarla usa «Administrar suscripción».", 409);
      }
    }
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      line_items: [{ price, quantity: 1 }],
      client_reference_id: user.uid,
      ...(sub?.stripeCustomerId ? { customer: sub.stripeCustomerId } : { customer_email: user.email ?? undefined }),
      subscription_data: { metadata: { uid: user.uid, plan, interval } },
      metadata: { uid: user.uid, plan, interval },
      locale: "es-419",
      // Cobro recurrente (LFPC art. 76 Bis): se informa monto, periodicidad y cómo cancelar antes de pagar.
      custom_text: {
        submit: {
          message: `Al suscribirte aceptas un cobro automático cada ${interval === "annual" ? "año" : "mes"} con esta tarjeta hasta que canceles. Puedes cancelar cuando quieras desde Mi cuenta, en «Administrar suscripción»; conservas el plan hasta el cierre del periodo y no se vuelve a cobrar. Te avisamos por correo antes de cada renovación. Consulta los Términos de uso en ${SITE_URL}/terminos.`,
        },
      },
      allow_promotion_codes: false,
      success_url: `${SITE_URL}/app/cuenta?plan=ok`,
      cancel_url: `${SITE_URL}/app/cuenta?plan=cancelado`,
    });
    if (!session.url) return err("No pudimos abrir el pago. Intenta de nuevo.", 502);
    return NextResponse.json({ ok: true, url: session.url }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[billing checkout]", e instanceof Error ? e.message : e);
    return err("No pudimos abrir el pago. Intenta de nuevo en un momento.", 502);
  }
}
