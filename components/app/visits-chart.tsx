"use client";

import { useState } from "react";
import type { PointerEvent } from "react";
import { cn } from "@/lib/utils";

export interface DayPoint {
  date: string; // YYYY-MM-DD
  views: number;
  orders: number;
}

const dayFmt = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short" });
const longFmt = new Intl.DateTimeFormat("es-MX", { weekday: "short", day: "numeric", month: "short" });
const at = (d: string) => new Date(d + "T12:00:00");
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Tope "redondo" del eje: 1, 2, 5 × 10ⁿ (mínimo 2 para que las marcas sean enteras). */
function niceMax(max: number) {
  if (max <= 2) return 2;
  const pow = 10 ** Math.floor(Math.log10(max));
  for (const m of [1, 2, 5, 10]) if (max <= m * pow) return m * pow;
  return max;
}

/** Gráfica de visitas por día con eje de valores, fechas, número sobre cada barra (periodos cortos) y detalle al tocar o pasar el cursor. */
export function VisitsChart({ series, height = 144, label }: { series: DayPoint[]; height?: number; label: string }) {
  const [active, setActive] = useState<number | null>(null);
  const n = series.length;
  const top = niceMax(Math.max(0, ...series.map((d) => d.views)));
  const ticks = [top, top / 2, 0];
  const showValues = n <= 14;
  const total = series.reduce((a, d) => a + d.views, 0);
  const best = series.reduce((a, b) => (b.views > a.views ? b : a), series[0]);
  const labelIdx = n <= 7 ? series.map((_, i) => i) : [0, Math.round((n - 1) / 4), Math.round((n - 1) / 2), Math.round(((n - 1) * 3) / 4), n - 1];
  // Con el dedo, las barras son muy angostas: se elige el día más cercano al deslizar o tocar.
  const pick = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse") return;
    const r = e.currentTarget.getBoundingClientRect();
    setActive(Math.max(0, Math.min(n - 1, Math.floor(((e.clientX - r.left) / r.width) * n))));
  };
  const sel = active != null ? series[active] : null;

  return (
    <figure aria-label={label} className="m-0">
      <div className="flex gap-2">
        <div className="relative w-7 shrink-0 text-right text-[11px] tabular-nums text-muted-foreground" style={{ height }} aria-hidden>
          {ticks.map((t, i) => (
            <span key={i} className="absolute right-0 -translate-y-1/2 leading-none" style={{ top: `${(i / 2) * 100}%` }}>
              {t}
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div
            className="relative touch-pan-y rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-spaceBlue/50"
            style={{ height }}
            role="group"
            tabIndex={0}
            aria-label="Visitas por día. Usa las flechas izquierda y derecha para recorrer los días."
            onFocus={() => setActive((a) => a ?? n - 1)}
            onBlur={() => setActive(null)}
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                e.preventDefault();
                setActive((a) => Math.max(0, Math.min(n - 1, (a ?? n - 1) + (e.key === "ArrowLeft" ? -1 : 1))));
              } else if (e.key === "Home" || e.key === "End") {
                e.preventDefault();
                setActive(e.key === "Home" ? 0 : n - 1);
              }
            }}
            onPointerLeave={(e) => e.pointerType === "mouse" && setActive(null)} onPointerDown={pick} onPointerMove={pick}>
            {ticks.map((_, i) => (
              <div key={i} aria-hidden className={cn("pointer-events-none absolute inset-x-0 border-t", i === 2 ? "border-ink/15" : "border-dashed border-ink/10")} style={{ top: `${(i / 2) * 100}%` }} />
            ))}
            <div className={cn("relative flex h-full items-end", n > 30 ? "gap-[2px]" : "gap-1")}>
              {series.map((d, i) => (
                <div
                  key={d.date}
                  aria-hidden
                  onPointerEnter={(e) => e.pointerType === "mouse" && setActive(i)}
                  onClick={() => setActive(i)}
                  className="group relative flex h-full min-w-0 flex-1 flex-col justify-end"
                >
                  {showValues && d.views > 0 && <span className="mb-0.5 text-center text-[11px] font-medium leading-none tabular-nums text-ink">{d.views}</span>}
                  <span
                    className={cn("block w-full rounded-t-[3px] transition-colors", d.views ? (active === i ? "bg-blueInk" : "bg-spaceBlue") : "bg-ink/10")}
                    style={{ height: d.views ? `${Math.max(3, (d.views / top) * (showValues ? 88 : 100))}%` : "2px" }}
                  />
                </div>
              ))}
            </div>
          </div>
          <div className="relative mt-1.5 h-4 text-[11px] text-muted-foreground" aria-hidden>
            {labelIdx.map((i) => (
              <span key={i} className="absolute whitespace-nowrap" style={{ left: `${n === 1 ? 0 : (i / (n - 1)) * 100}%`, transform: i === 0 ? "none" : i === n - 1 ? "translateX(-100%)" : "translateX(-50%)" }}>
                {dayFmt.format(at(series[i].date))}
              </span>
            ))}
          </div>
        </div>
      </div>
      <figcaption className="mt-3 min-h-5 text-sm text-ink" aria-live="polite">
        {sel ? (
          <>
            <strong className="font-medium">{longFmt.format(at(sel.date))}:</strong> {plural(sel.views, "visita", "visitas")} · {plural(sel.orders, "pedido enviado", "pedidos enviados")}
          </>
        ) : total ? (
          <span className="text-muted-foreground">
            Total del periodo: <strong className="font-medium text-ink">{plural(total, "visita", "visitas")}</strong>. Mejor día: {dayFmt.format(at(best.date))}, con {best.views}. Toca una barra para ver su día.
          </span>
        ) : (
          <span className="text-muted-foreground">Todavía no hay visitas en este periodo. Comparte tu link para empezar.</span>
        )}
      </figcaption>
    </figure>
  );
}
