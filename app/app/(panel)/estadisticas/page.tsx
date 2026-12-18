import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth/session";
import { getLimits, getSales, getStats, getStoreForView, topViewedProducts } from "@/lib/data/queries";
import { formatPrice, todayKey } from "@/lib/format";
import { limitsFor } from "@/lib/plan";
import { UndoSaleButton } from "@/components/app/undo-sale-button";
import { PageHeader, Panel } from "@/components/app/shell";
import { LockedHint } from "@/components/app/upgrade-hint";
import { VisitsChart } from "@/components/app/visits-chart";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Estadísticas" };
const RANGES = [7, 30, 90, 365] as const;
const RANGE_LABEL: Record<number, string> = { 7: "7 días", 30: "30 días", 90: "90 días", 365: "12 meses" };
const UPGRADE_FOR: Record<number, string> = { 90: "Cohete", 365: "Estación" };
const dayFmt = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short" });

export default async function StatsPage({ searchParams }: { searchParams: Promise<{ dias?: string }> }) {
  const user = await requireUser();
  const { dias } = await searchParams;
  const [store, base] = await Promise.all([getStoreForView(user.uid), getLimits()]);
  if (!store) return null;
  // El historial visible depende del plan: lo que excede se muestra bloqueado y se corta también en el servidor.
  const maxDays = limitsFor(base, store).statsDays;
  const wanted = Number(dias);
  const range = (RANGES as readonly number[]).includes(wanted) && wanted <= maxDays ? wanted : 30;
  const [stats, sales] = await Promise.all([getStats(user.uid, range), getSales(user.uid, range)]);

  const days = Array.from({ length: range }, (_, i) => todayKey(new Date(Date.now() - (range - 1 - i) * 86_400_000)));
  const byDay = new Map(stats.map((s) => [s.date, s]));
  const series = days.map((d) => ({ date: d, views: byDay.get(d)?.views ?? 0, orders: byDay.get(d)?.ordersSent ?? 0 }));
  const views = series.reduce((n, d) => n + d.views, 0);
  const orders = series.reduce((n, d) => n + d.orders, 0);
  const rate = views ? Math.round((orders / views) * 1000) / 10 : 0;

  const pv = new Map<string, number>();
  for (const s of stats) for (const [id, n] of Object.entries(s.productViews ?? {})) pv.set(id, (pv.get(id) ?? 0) + n);
  const top = await topViewedProducts(user.uid, pv, 10);

  const units = sales.reduce((n, s) => n + s.qty, 0);
  const priced = sales.filter((s) => s.unitPrice != null);
  const revenue = priced.reduce((n, s) => n + s.qty * s.unitPrice!, 0);
  const byProduct = new Map<string, { name: string; units: number; revenue: number }>();
  for (const s of sales) {
    const cur = byProduct.get(s.productId) ?? { name: s.productName, units: 0, revenue: 0 };
    cur.units += s.qty;
    cur.revenue += s.unitPrice != null ? s.qty * s.unitPrice : 0;
    byProduct.set(s.productId, cur);
  }
  const bestSellers = [...byProduct.values()].sort((a, b) => b.units - a.units).slice(0, 10);
  const when = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

  return (
    <>
      <PageHeader
        title="Estadísticas"
        description="Qué tanto se ve tu catálogo y cuántos pedidos salen de él."
        action={
          <nav aria-label="Periodo" data-tour="stats-range" className="flex w-full justify-between gap-0.5 rounded-full bg-cloud p-1 sm:w-auto sm:justify-start sm:gap-1">
            {RANGES.map((r) =>
              r <= maxDays ? (
                <Link key={r} href={`/app/estadisticas?dias=${r}`} aria-current={r === range ? "page" : undefined} className={cn("inline-flex min-h-11 items-center whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium sm:px-3.5", r === range ? "bg-white text-ink shadow-sm" : "text-muted-foreground hover:text-ink")}>
                  {RANGE_LABEL[r]}
                </Link>
              ) : (
                <LockedHint key={r} align="end" message={`Mejora a ${UPGRADE_FOR[r]} para ver ${r === 365 ? "12 meses" : `${r} días`} de estadísticas.`}>
                  {RANGE_LABEL[r]}
                </LockedHint>
              ),
            )}
          </nav>
        }
      />
      <div className="grid grid-cols-1 gap-4">
        <Panel>
          <dl className="grid grid-cols-1 gap-5 sm:grid-cols-3">
            <div>
              <dt className="text-sm text-muted-foreground">Visitas</dt>
              <dd className="font-display text-4xl font-semibold tabular-nums text-ink">{views}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">Pedidos enviados</dt>
              <dd className="font-display text-4xl font-semibold tabular-nums text-ink">{orders}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">De cada 100 visitas, piden</dt>
              <dd className="font-display text-4xl font-semibold tabular-nums text-ink">{rate}</dd>
            </div>
          </dl>
        </Panel>
        <div data-tour="stats-chart">
        <Panel title={`Visitas por día, ${range === 365 ? "últimos 12 meses" : `últimos ${range} días`}`}>
          <VisitsChart series={series} label={`Visitas por día, últimos ${range} días`} />
          <p className="mt-2 text-xs text-muted-foreground">Un pedido enviado es cuando alguien toca “Mandar pedido por WhatsApp”.</p>
        </Panel>
        </div>
        <div data-tour="stats-sales">
        <Panel title="Ventas registradas">
          {sales.length === 0 ? (
            <p className="text-sm text-muted-foreground">Cuando registres una venta con “Vendí” en tus productos, aquí verás cuántas piezas y cuánto vendiste.</p>
          ) : (
            <>
              <dl className="grid grid-cols-1 gap-5 sm:grid-cols-3">
                <div>
                  <dt className="text-sm text-muted-foreground">Piezas vendidas</dt>
                  <dd className="font-display text-4xl font-semibold tabular-nums text-ink">{units}</dd>
                </div>
                <div>
                  <dt className="text-sm text-muted-foreground">Ventas registradas</dt>
                  <dd className="font-display text-4xl font-semibold tabular-nums text-ink">{sales.length}</dd>
                </div>
                <div>
                  <dt className="text-sm text-muted-foreground">Ingresos</dt>
                  <dd className="font-display text-4xl font-semibold tabular-nums text-ink">{formatPrice(revenue)}</dd>
                </div>
              </dl>
              {priced.length < sales.length && <p className="mt-2 text-xs text-muted-foreground">Los ingresos no incluyen ventas de productos sin precio.</p>}
              <h3 className="mt-6 text-sm font-medium text-ink">Lo que más vendes</h3>
              <ol className="mt-1 divide-y divide-ink/5">
                {bestSellers.map((b, i) => (
                  <li key={b.name + i} className="flex items-center justify-between gap-3 py-2.5 text-[0.95rem]">
                    <span className="min-w-0 truncate text-ink">
                      <span className="mr-2 tabular-nums text-muted-foreground">{i + 1}.</span>
                      {b.name}
                    </span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">{b.units} {b.units === 1 ? "pieza" : "piezas"}{b.revenue ? ` · ${formatPrice(b.revenue)}` : ""}</span>
                  </li>
                ))}
              </ol>
              <h3 className="mt-6 text-sm font-medium text-ink">Últimas ventas</h3>
              <ul className="mt-1 divide-y divide-ink/5">
                {sales.slice(0, 15).map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-3 py-1.5 text-[0.95rem]">
                    <span className="min-w-0 truncate text-ink">
                      {s.qty} × {s.productName}
                      {s.value && <span className="text-muted-foreground"> · {s.value}</span>}
                      <span className="text-muted-foreground"> · {when.format(new Date(s.at))}</span>
                    </span>
                    <UndoSaleButton saleId={s.id} />
                  </li>
                ))}
              </ul>
            </>
          )}
        </Panel>
        </div>
        <Panel title="Productos más vistos">
          {top.length === 0 ? (
            <p className="text-sm text-muted-foreground">Cuando alguien abra tus productos, aquí verás cuáles llaman más la atención.</p>
          ) : (
            <ol className="divide-y divide-ink/5">
              {top.map(({ product, n }, i) => (
                <li key={product!.id} className="flex items-center justify-between gap-3 py-2.5 text-[0.95rem]">
                  <span className="min-w-0 truncate text-ink">
                    <span className="mr-2 tabular-nums text-muted-foreground">{i + 1}.</span>
                    {product!.name}
                  </span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">{n} {n === 1 ? "vista" : "vistas"}</span>
                </li>
              ))}
            </ol>
          )}
        </Panel>
      </div>
    </>
  );
}
