"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/button";
import { FREE_PLAN, PLAN_LIMITS, PLAN_NAME, type PlanId } from "@/lib/plan";
import { ANNUAL_CENTS, MONTHLY_CENTS, annualPerMonthPesos, annualSavingsPesos, centsToPesos, type BillingInterval } from "@/lib/plan-prices";
import type { SubscriptionStatus } from "@/lib/types";

const ORDER: Exclude<PlanId, "galaxia">[] = ["satelite", "cohete", "estacion"];
const dateFmt = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "long", year: "numeric" });

export interface PlanPanelProps {
  plan: PlanId;
  status: SubscriptionStatus | null;
  renewsAt: number | null;
  cancelAtPeriodEnd: boolean;
  /** Cuenta con cobro de Stripe (puede abrir el portal). */
  hasStripe: boolean;
  courtesy: boolean;
  /** Con el cobro pendiente: hasta cuándo se conserva el plan (ms). */
  pastDueUntil?: number | null;
  /** Periodo de cobro de la suscripción actual, si la hay. */
  billing?: BillingInterval | null;
}

/** Selector mensual / anual. Cada opción mide al menos 44 px de alto. */
export function IntervalToggle({ value, onChange }: { value: BillingInterval; onChange: (v: BillingInterval) => void }) {
  const opts: { id: BillingInterval; label: string; hint?: string }[] = [
    { id: "monthly", label: "Mensual" },
    { id: "annual", label: "Anual", hint: "2 meses gratis" },
  ];
  return (
    <div role="group" aria-label="Periodo de pago" className="inline-flex rounded-full bg-spaceMist p-1">
      {opts.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={value === o.id}
          onClick={() => onChange(o.id)}
          className={`flex min-h-11 items-center gap-1.5 rounded-full px-4 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blueInk ${
            value === o.id ? "bg-white text-ink shadow-sm ring-1 ring-ink/5" : "text-ink/80 hover:text-ink"
          }`}
        >
          {o.label}
          {o.hint && <span className="rounded-full bg-[#E3F4EA] px-2 py-0.5 text-[11px] font-semibold text-[#136F35]">{o.hint}</span>}
        </button>
      ))}
    </div>
  );
}

export async function go(path: string, body?: object) {
  const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) });
  const data = (await res.json().catch(() => null)) as { ok?: boolean; url?: string; error?: string } | null;
  if (!res.ok || !data?.ok || !data.url) throw new Error(data?.error || "No pudimos abrir el pago. Intenta de nuevo.");
  window.location.assign(data.url);
}

export function PlanPanel({ plan, status, renewsAt, cancelAtPeriodEnd, hasStripe, courtesy, billing, pastDueUntil = null }: PlanPanelProps) {
  const params = useSearchParams();
  const [busy, setBusy] = React.useState<string | null>(null);
  const [interval, setInterval] = React.useState<BillingInterval>(billing === "annual" ? "annual" : "monthly");

  React.useEffect(() => {
    const p = params.get("plan");
    if (p === "ok") toast.success("Listo, estamos activando tu plan. En unos segundos aparece aquí.");
    else if (p === "cancelado") toast.info("No se hizo ningún cobro.");
  }, [params]);

  async function run(key: string, path: string, body?: object) {
    setBusy(key);
    try {
      await go(path, body);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No pudimos abrir el pago. Intenta de nuevo.");
      setBusy(null);
    }
  }

  const paid = plan !== "satelite";
  const note =
    courtesy ? "Tu cuenta tiene un plan de cortesía."
    : status === "past_due"
      ? pastDueUntil && pastDueUntil > Date.now()
        ? `No pudimos cobrar tu última renovación. Actualiza tu tarjeta antes del ${dateFmt.format(pastDueUntil)} para no perder tu plan.`
        : "No pudimos cobrar tu renovación y tu plan está en pausa: tu catálogo se ajusta a los límites del plan gratis. Actualiza tu tarjeta y se reactiva al cobrarse."
    : paid && renewsAt
      ? cancelAtPeriodEnd ? `Tu plan termina el ${dateFmt.format(renewsAt)}.`
        : `Se renueva el ${dateFmt.format(renewsAt)}.`
      : "Eliges pago mensual o anual y puedes cancelar al cierre del periodo.";
  return (
    <section aria-labelledby="plan-title" data-tour="plan" className="rounded-2xl bg-white p-4 ring-1 ring-ink/5 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h2 id="plan-title" className="font-display text-lg font-semibold text-ink">Tu plan</h2>
          <p className={`text-sm ${status === "past_due" ? "text-destructive" : "text-muted-foreground"}`}>{note}</p>
        </div>
        {!courtesy && hasStripe && (
          <Button variant="secondary" size="sm" loading={busy === "portal"} loadingText="Abriendo…" onClick={() => run("portal", "/api/billing/portal")}>
            Administrar suscripción
          </Button>
        )}
      </div>
      {!courtesy && (
        <div className="mt-3">
          <IntervalToggle value={interval} onChange={setInterval} />
          {paid && hasStripe && <p className="mt-2 text-[13px] text-muted-foreground">Para cambiar tu periodo de pago, usa «Administrar suscripción».</p>}
        </div>
      )}
      <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
        {ORDER.map((id) => {
          const lim = id === "satelite" ? FREE_PLAN : PLAN_LIMITS[id];
          const current = id === plan;
          // Quien canceló conserva su cliente de Stripe pero ya no tiene suscripción vigente: puede contratar de nuevo.
          const canBuy = !courtesy && !current && id !== "satelite" && !paid;
          return (
            <div key={id} className={`flex flex-col rounded-xl p-3.5 ring-1 ${current ? "bg-primary/5 ring-primary/40" : "ring-ink/10"}`}>
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-semibold text-ink">{PLAN_NAME[id]}</h3>
                {current && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">Tu plan</span>}
              </div>
              <p className="mt-0.5 text-xl font-semibold text-ink">
                {id === "satelite" ? "Gratis" : centsToPesos(interval === "annual" ? ANNUAL_CENTS[id] : MONTHLY_CENTS[id])}
                {id !== "satelite" && <span className="text-xs font-normal text-muted-foreground"> MXN {interval === "annual" ? "al año" : "al mes"}</span>}
              </p>
              {id !== "satelite" && interval === "annual" && (
                <p className="text-xs text-muted-foreground">Equivale a unos {`$${annualPerMonthPesos(id)}`} al mes. Ahorras {`$${annualSavingsPesos(id)}`}.</p>
              )}
              <p className="mt-1.5 flex-1 text-[13px] leading-snug text-ink/70">
                {lim.products} productos · {lim.categories} categorías · {lim.imagesPerProduct} fotos por producto · estadísticas de {lim.statsDays === 365 ? "12 meses" : `${lim.statsDays} días`}
              </p>
              {canBuy && (
                <Button className="mt-3" size="sm" loading={busy === id} loadingText="Abriendo…" onClick={() => run(id, "/api/billing/checkout", { plan: id, interval })}>
                  Elegir {PLAN_NAME[id]}
                </Button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
