#!/usr/bin/env node
/**
 * Crea (o reutiliza) los productos y precios de Space en Stripe y muestra las variables de entorno.
 *
 *   STRIPE_SECRET_KEY=sk_test_... node scripts/stripe-setup.mjs
 *
 * Es idempotente: busca los precios por `lookup_key`, así que correrlo dos veces no duplica nada.
 * La llave se lee solo del entorno; no se imprime ni se guarda.
 */
import Stripe from "stripe";

const key = (process.env.STRIPE_SECRET_KEY ?? "").trim();
if (!key) {
  console.error("Falta STRIPE_SECRET_KEY en el entorno.");
  process.exit(1);
}
const stripe = new Stripe(key);
const live = key.startsWith("sk_live_") || key.startsWith("rk_live_");
console.log(`Modo: ${live ? "PRODUCCIÓN" : "prueba"}`);

const PLANS = [
  { id: "cohete", name: "Space Cohete", lookup: "space_cohete_mensual", cents: 14900, env: "STRIPE_PRICE_COHETE", desc: "Hasta 200 productos, 25 categorías y 8 fotos por producto." },
  { id: "estacion", name: "Space Estación", lookup: "space_estacion_mensual", cents: 34900, env: "STRIPE_PRICE_ESTACION", desc: "Hasta 500 productos, 50 categorías y 10 fotos por producto." },
];

const out = [];
for (const p of PLANS) {
  const found = await stripe.prices.list({ lookup_keys: [p.lookup], active: true, limit: 1 });
  let price = found.data[0];
  if (!price) {
    const product = await stripe.products.create({ name: p.name, description: p.desc, metadata: { plan: p.id } });
    price = await stripe.prices.create({
      product: product.id,
      currency: "mxn",
      unit_amount: p.cents,
      recurring: { interval: "month" },
      lookup_key: p.lookup,
      metadata: { plan: p.id },
    });
    console.log(`Creado ${p.name}: ${price.id}`);
  } else {
    console.log(`Ya existía ${p.name}: ${price.id}`);
  }
  out.push(`${p.env}=${price.id}`);
}
console.log("\nPon estas variables en Netlify (no en el repo):\n" + out.join("\n"));
