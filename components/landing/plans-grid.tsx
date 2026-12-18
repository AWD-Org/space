"use client";

import * as React from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { IntervalToggle } from "@/components/app/plan-panel";
import { FREE_PLAN, PLAN_LIMITS, PLAN_NAME, type PlanId } from "@/lib/plan";
import { ANNUAL_CENTS, MONTHLY_CENTS, annualPerMonthPesos, annualSavingsPesos, centsToPesos, type BillingInterval } from "@/lib/plan-prices";

const ORDER: PlanId[] = ["satelite", "cohete", "estacion"];

const statsLabel = (days: number) => (days === 365 ? "12 meses" : `${days} días`);

/** Tarjetas de planes de la landing, con selector mensual / anual. */
export function PlansGrid() {
  const [interval, setInterval] = React.useState<BillingInterval>("monthly");
  return (
    <div>
      <div className="mt-8 flex justify-start">
        <IntervalToggle value={interval} onChange={setInterval} />
      </div>
      <ul className="mt-6 grid gap-4 lg:grid-cols-3">
        {ORDER.map((id) => {
          const lim = id === "satelite" ? FREE_PLAN : PLAN_LIMITS[id];
          const rows: [string, string][] = [
            ["Productos", String(lim.products)],
            ["Categorías", String(lim.categories)],
            ["Fotos por producto", String(lim.imagesPerProduct)],
            ["Historial de estadísticas", statsLabel(lim.statsDays)],
          ];
          return (
            <li key={id} className="flex flex-col rounded-3xl bg-white p-6 ring-1 ring-ink/10 sm:p-7">
              <h3 className="font-display text-xl font-semibold text-ink">{PLAN_NAME[id]}</h3>
              <p className="mt-3 font-display text-4xl font-semibold text-ink">
                {id === "satelite" ? "Gratis" : centsToPesos(interval === "annual" ? ANNUAL_CENTS[id] : MONTHLY_CENTS[id])}
                {id !== "satelite" && <span className="ml-1.5 text-base font-normal text-muted-foreground">MXN {interval === "annual" ? "al año" : "al mes"}</span>}
              </p>
              <p className="mt-1 min-h-5 text-sm text-muted-foreground">
                {id === "satelite" ? "Sin tarjeta." : interval === "annual" ? `Equivale a unos $${annualPerMonthPesos(id)} al mes. Ahorras $${annualSavingsPesos(id)}.` : "Cancelas cuando quieras."}
              </p>
              <dl className="mt-5 flex-1 divide-y divide-ink/10 border-y border-ink/10">
                {rows.map(([k, v]) => (
                  <div key={k} className="flex items-baseline justify-between gap-4 py-3">
                    <dt className="text-ink/80">{k}</dt>
                    <dd className="font-display text-lg font-semibold text-ink">{v}</dd>
                  </div>
                ))}
              </dl>
              <Button asChild size="lg" variant={id === "satelite" ? "primary" : "secondary"} className="mt-6 min-h-12">
                <Link href={`/registro?utm_source=landing&utm_medium=planes&utm_content=${id}`}>{id === "satelite" ? "Crear mi catálogo gratis" : "Crear mi catálogo"}</Link>
              </Button>
            </li>
          );
        })}
      </ul>
      <p className="mt-5 max-w-3xl text-sm leading-relaxed text-muted-foreground">
        Empiezas gratis y cambias de plan desde Mi cuenta cuando lo necesites. Precios en pesos mexicanos con IVA incluido. Si cancelas, conservas el plan hasta el cierre del periodo que ya pagaste.
      </p>
    </div>
  );
}
