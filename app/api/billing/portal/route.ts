import { NextResponse, type NextRequest } from "next/server";
import { BILLING_ENABLED, SITE_URL } from "@/lib/env";
import { getSessionUser } from "@/lib/auth/session";
import { getStore } from "@/lib/data/queries";
import { clientIp, rateLimited } from "@/lib/rate-limit";
import { fixedPortalConfig, getStripe } from "@/lib/billing/stripe";

export const runtime = "nodejs";

const err = (error: string, status: number) => NextResponse.json({ ok: false, error }, { status, headers: { "Cache-Control": "no-store" } });

/** Abre el portal de Stripe para cambiar de plan, actualizar la tarjeta, cancelar o ver facturas (con plan a la medida: solo tarjeta y facturas). */
export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return err("Tu sesión terminó. Vuelve a entrar.", 401);
  if (rateLimited(`portal:${user.uid}:${clientIp(req)}`, 8, 60_000)) return err("Demasiados intentos. Espera un momento.", 429);

  const store = await getStore(user.uid);
  const custom = store?.customPlan === "galaxia";
  if (!BILLING_ENABLED && !custom) return err("El cobro todavía no está disponible.", 503);
  const stripe = getStripe();
  if (!stripe) return err("El cobro todavía no está configurado.", 503);
  // El plan a la medida solo abre el portal sin cambio de plan ni cancelación. Sin esa configuración no se abre ninguno: nunca el portal completo.
  const configuration = custom ? fixedPortalConfig() : null;
  if (custom && !configuration) return err("Tu suscripción todavía no está disponible. Escríbenos a hello@amoxtli.tech.", 503);
  const customer = store?.subscription?.stripeCustomerId;
  if (!customer) return err("Todavía no tienes una suscripción.", 409);

  try {
    const session = await stripe.billingPortal.sessions.create({ customer, return_url: `${SITE_URL}/app/cuenta`, locale: "es-419", ...(configuration ? { configuration } : {}) });
    return NextResponse.json({ ok: true, url: session.url }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[billing portal]", e instanceof Error ? e.message : e);
    return err("No pudimos abrir tu suscripción. Intenta de nuevo en un momento.", 502);
  }
}
