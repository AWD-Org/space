"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/button";
import { PLAN_LIMITS } from "@/lib/plan";
import { go } from "@/components/app/plan-panel";
import type { SubscriptionStatus } from "@/lib/types";

const dateFmt = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "long", year: "numeric" });

export interface CustomPlanPanelProps {
  /** El plan Galaxia está vigente (suscripción activa o con pago pendiente dentro de la gracia). */
  active: boolean;
  status: SubscriptionStatus | null;
  renewsAt: number | null;
  hasStripe: boolean;
  /** Con el cobro pendiente: hasta cuándo se conserva el plan (ms). */
  pastDueUntil?: number | null;
  amountPesos: number;
}

/** Plan a la medida: se contrata una vez, y después solo se actualiza la tarjeta y se ven las facturas. No cambia de plan ni se cancela desde aquí. */
export function CustomPlanPanel({ active, status, renewsAt, hasStripe, pastDueUntil = null, amountPesos }: CustomPlanPanelProps) {
  const params = useSearchParams();
  const [busy, setBusy] = React.useState<string | null>(null);
  const lim = PLAN_LIMITS.galaxia;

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

  const note =
    status === "past_due"
      ? pastDueUntil && pastDueUntil > Date.now()
        ? `No pudimos cobrar tu última mensualidad. Actualiza tu tarjeta antes del ${dateFmt.format(pastDueUntil)} para no perder tu plan.`
        : "No pudimos cobrar tu mensualidad y tu plan está en pausa: tu catálogo se ajusta a los límites del plan gratis. Actualiza tu tarjeta y se reactiva al cobrarse."
      : active && renewsAt
        ? `Se renueva el ${dateFmt.format(renewsAt)}.`
        : active
          ? "Tu plan está activo."
          : "Activa tu plan para usar los límites de tu contrato.";

  return (
    <section aria-labelledby="plan-title" data-tour="plan" className="rounded-2xl bg-white p-4 ring-1 ring-ink/5 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h2 id="plan-title" className="font-display text-lg font-semibold text-ink">Tu plan Galaxia</h2>
          <p className={`text-sm ${status === "past_due" ? "text-destructive" : "text-muted-foreground"}`}>{note}</p>
        </div>
        {hasStripe ? (
          <Button variant="secondary" size="sm" loading={busy === "portal"} loadingText="Abriendo…" onClick={() => run("portal", "/api/billing/portal")}>
            Tarjeta y facturas
          </Button>
        ) : (
          <Button size="sm" loading={busy === "galaxia"} loadingText="Abriendo…" onClick={() => run("galaxia", "/api/billing/checkout", { plan: "galaxia" })}>
            Activar mi plan Galaxia
          </Button>
        )}
      </div>
      <div className="mt-3 rounded-xl bg-primary/5 p-3.5 ring-1 ring-primary/40">
        <p className="text-xl font-semibold text-ink">
          ${amountPesos} <span className="text-xs font-normal text-muted-foreground">MXN al mes, IVA incluido, durante 12 meses</span>
        </p>
        <p className="mt-1.5 text-[13px] leading-snug text-ink/70">
          {lim.products.toLocaleString("es-MX")} productos · {lim.categories} categorías · {lim.imagesPerProduct} fotos por producto · estadísticas de 12 meses
        </p>
      </div>
      <p className="mt-3 text-[13px] text-muted-foreground">Tu plan es a la medida. Para cualquier cambio, escríbenos a hello@amoxtli.tech.</p>
    </section>
  );
}
