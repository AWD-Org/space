"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Segmented } from "@/components/ui/segmented";
import { Switch } from "@/components/ui/switch";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { useReauth } from "@/components/admin/reauth";
import { deleteAccountAsAdmin, setCustomPlan, setLimits, setStoreState, setSubscription } from "@/lib/actions/admin";
import { PLAN_OPTIONS, STATUS_LABEL, STATUS_STYLE, fmtDate } from "@/lib/admin-labels";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import type { ActionResult, SubscriptionStatus } from "@/lib/types";

export type AdminUser = {
  id: string;
  name: string;
  slug: string;
  status: "draft" | "published";
  isOpen: boolean;
  planName: string;
  subStatus: SubscriptionStatus;
  renewsOn: string;
  amount: string;
  note: string;
  billing: "" | "monthly" | "annual";
  courtesy: boolean;
  /** Fin de la pausa pedida por el dueño (ms), si sigue vigente. */
  pausedUntil: number | null;
  limits: { products: string; categories: string; imagesPerProduct: string };
  /** Plan a la medida asignado a la tienda. */
  customPlan: "" | "galaxia";
  /** Correo del dueño (se pide escribirlo para confirmar el borrado). */
  email: string;
  /** Motivo por el que la cuenta no se puede eliminar, si lo hay. */
  deleteBlocked: string | null;
};

/** Cada acción tiene su llave: así solo el botón que se tocó muestra el spinner y el resto queda bloqueado. */
type Key = "plan" | "courtesy" | "manual" | "limits" | "orders" | "pause" | "publish" | "delete";
type Exec = (key: Key, fn: () => Promise<ActionResult>, okMessage: string) => Promise<boolean>;

const BILLING_LABEL = { monthly: "Mensual", annual: "Anual" } as const;

function Section({ title, description, children }: { title: string; description?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="border-t border-ink/10 pt-4 first:border-t-0 first:pt-0">
      <h2 className="text-sm font-medium text-ink">{title}</h2>
      {description && <p className="mt-1 text-xs text-muted-foreground">{description}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

function Item({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 break-words font-medium text-ink">{children}</dd>
    </div>
  );
}

/** Registro de la suscripción a mano. Solo cambia lo que Space guarda; no toca Stripe. */
function ManualForm({ u, busy, locked, exec }: { u: AdminUser; busy: boolean; locked: boolean; exec: Exec }) {
  const [f, setF] = React.useState({ planName: u.planName, status: u.subStatus, renewsOn: u.renewsOn, amount: u.amount, note: u.note, billing: u.billing, courtesy: u.courtesy });
  const set = (k: "planName" | "status" | "renewsOn" | "amount" | "note" | "billing") => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((p) => ({ ...p, [k]: e.target.value }));
  // Galaxia es un plan a la medida: se asigna en «Plan de la cuenta», no aquí. Solo se muestra si la cuenta ya lo tiene (o un nombre histórico), para no perder su valor.
  const manualPlans = [...PLAN_OPTIONS.filter((p) => p !== "Galaxia" || f.planName === "Galaxia"), ...((PLAN_OPTIONS as readonly string[]).includes(f.planName) ? [] : [f.planName])];
  return (
    <div id={`manual-${u.id}`} className="mt-1 space-y-3">
      <p className="text-xs text-muted-foreground">Cambia solo el registro que guarda Space. No cobra ni modifica nada en Stripe.</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Plan" htmlFor={`plan-${u.id}`}>
          <Select id={`plan-${u.id}`} value={f.planName} onChange={set("planName")} disabled={locked}>
            {manualPlans.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </Select>
        </Field>
        <Field label="Estado" htmlFor={`st-${u.id}`}>
          <Select id={`st-${u.id}`} value={f.status} onChange={set("status")} disabled={locked}>
            {(Object.keys(STATUS_LABEL) as SubscriptionStatus[]).map((k) => (
              <option key={k} value={k}>{STATUS_LABEL[k]}</option>
            ))}
          </Select>
        </Field>
        <Field label="Periodo" htmlFor={`bil-${u.id}`}>
          <Select id={`bil-${u.id}`} value={f.billing} onChange={set("billing")} disabled={locked}>
            <option value="">Sin definir</option>
            <option value="monthly">Mensual</option>
            <option value="annual">Anual</option>
          </Select>
        </Field>
        <Field label="Próxima renovación" htmlFor={`ren-${u.id}`}>
          <Input id={`ren-${u.id}`} type="date" value={f.renewsOn} onChange={set("renewsOn")} disabled={locked} />
        </Field>
        <Field label="Monto por periodo (MXN)" htmlFor={`amt-${u.id}`}>
          <Input id={`amt-${u.id}`} inputMode="decimal" value={f.amount} onChange={set("amount")} placeholder="0" disabled={locked} />
        </Field>
        <Field label="Nota interna" htmlFor={`note-${u.id}`}>
          <Input id={`note-${u.id}`} value={f.note} onChange={set("note")} maxLength={300} disabled={locked} />
        </Field>
      </div>
      <Button size="sm" variant="secondary" onClick={() => exec("manual", () => setSubscription(u.id, f), "Suscripción guardada.")} loading={busy} loadingText="Guardando…" disabled={locked}>
        Guardar edición manual
      </Button>
    </div>
  );
}

/** Confirmación del borrado de cuenta: hay que escribir el correo del dueño. En móvil sale desde abajo. */
function DeleteAccountDialog({ u, open, onOpenChange, busy, exec }: { u: AdminUser; open: boolean; onOpenChange: (o: boolean) => void; busy: boolean; exec: Exec }) {
  const [typed, setTyped] = React.useState("");
  React.useEffect(() => {
    if (!open) setTyped("");
  }, [open]);
  const matches = typed.trim().toLowerCase() === u.email.toLowerCase();
  async function go() {
    const ok = await exec("delete", () => deleteAccountAsAdmin(u.id, typed), "Cuenta eliminada.");
    if (ok) onOpenChange(false);
  }
  return (
    <Sheet open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <SheetContent title={`¿Eliminar la cuenta de ${u.name}?`} description="Se borran para siempre la tienda, los productos, las categorías, las fotos, las estadísticas y el usuario. No se puede deshacer." side="bottom">
        <div className="space-y-4 px-5 pb-safe pb-6 pt-5 sm:px-6">
          <Field label={`Escribe ${u.email} para confirmar`} htmlFor={`del-${u.id}`}>
            <Input id={`del-${u.id}`} type="email" inputMode="email" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} disabled={busy} />
          </Field>
          <div className="flex flex-col gap-2 sm:flex-row-reverse">
            <Button type="button" variant="danger" size="lg" className="w-full sm:w-auto" onClick={go} disabled={!matches} loading={busy} loadingText="Eliminando…">
              Eliminar para siempre
            </Button>
            <Button type="button" variant="secondary" size="lg" className="w-full sm:w-auto" onClick={() => onOpenChange(false)} disabled={busy}>
              Cancelar
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

/** Administración de una cuenta desde la tabla de usuarios: plan, suscripción, tienda y límites. */
export function UserAdmin({ u }: { u: AdminUser }) {
  const router = useRouter();
  const { guarded, dialog } = useReauth();
  const [open, setOpen] = React.useState(false);
  const [manualOpen, setManualOpen] = React.useState(false);
  const [confirm, setConfirm] = React.useState(false);
  const [delOpen, setDelOpen] = React.useState(false);
  const [busy, setBusy] = React.useState<Key | null>(null);
  const [refreshing, setRefreshing] = React.useState<Key | null>(null);
  const [pending, startTransition] = React.useTransition();
  const [planChoice, setPlanChoice] = React.useState<"" | "galaxia">(u.customPlan);
  const [courtesy, setCourtesy] = React.useState(u.courtesy);
  const [lim, setLim] = React.useState(u.limits);
  const setL = (k: keyof typeof lim) => (e: React.ChangeEvent<HTMLInputElement>) => setLim((p) => ({ ...p, [k]: e.target.value.replace(/\D/g, "") }));

  // Lo que ve el servidor manda: al llegar datos nuevos, los controles se alinean con ellos.
  React.useEffect(() => setPlanChoice(u.customPlan), [u.customPlan]);
  React.useEffect(() => setCourtesy(u.courtesy), [u.courtesy]);
  React.useEffect(() => {
    if (!pending) setRefreshing(null);
  }, [pending]);

  // El spinner dura lo que tarda la acción y también lo que tarda en llegar el panel actualizado.
  const active = busy ?? refreshing;
  const locked = active !== null;
  const loading = (k: Key) => active === k;

  const exec: Exec = async (key, fn, okMessage) => {
    setBusy(key);
    const res = await guarded(fn);
    if (!res.ok) {
      setBusy(null);
      toast.error(res.error);
      return false;
    }
    toast.success(okMessage);
    setRefreshing(key);
    setBusy(null);
    startTransition(() => router.refresh());
    return true;
  };

  const state = (key: Key, patch: { status?: "draft" | "published"; isOpen?: boolean; resumePause?: boolean }, msg: string) => exec(key, () => setStoreState(u.id, patch), msg);

  async function toggleCourtesy(next: boolean) {
    setCourtesy(next);
    const ok = await exec(
      "courtesy",
      () => setSubscription(u.id, { planName: u.planName, status: u.subStatus, renewsOn: u.renewsOn, amount: u.amount, note: u.note, billing: u.billing, courtesy: next }),
      next ? "Cuenta de cortesía activada." : "Cuenta de cortesía quitada."
    );
    if (!ok) setCourtesy(!next);
  }

  const manualKey = [u.planName, u.subStatus, u.renewsOn, u.amount, u.note, u.billing, u.courtesy].join("|");
  const panelId = `admin-${u.id}`;

  return (
    <div className={cn(open && "w-full")}>
      <Button variant="soft" size="sm" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-controls={panelId} aria-label={`Administrar ${u.name}`}>
        {open ? "Cerrar" : "Administrar"}
      </Button>
      {open && (
        <div id={panelId} className="mt-3 space-y-4 rounded-2xl bg-cloud/60 p-4 text-left sm:p-5">
          <Section
            title="Plan de la cuenta"
            description={
              planChoice === "galaxia"
                ? "Galaxia: en su cuenta ve «Activar mi plan Galaxia» ($797 al mes) y, ya suscrita, solo tarjeta y facturas. No puede cambiar ni cancelar el plan."
                : "Plan general: ve el cobro y los planes de Space solo cuando el cobro general está encendido."
            }
          >
            <Segmented
              label="Plan de la cuenta"
              value={planChoice}
              onChange={setPlanChoice}
              options={[
                { value: "", label: "Plan general" },
                { value: "galaxia", label: "Galaxia a la medida" },
              ]}
            />
            {planChoice === "galaxia" && <p className="mt-2 text-xs text-muted-foreground">1,500 productos, 50 categorías, 10 fotos por producto y 12 meses de estadísticas.</p>}
            <Button
              className="mt-3"
              size="sm"
              onClick={() => exec("plan", () => setCustomPlan(u.id, planChoice), planChoice ? "Plan a la medida activado: su cuenta ya puede contratar Galaxia." : "Plan a la medida quitado.")}
              loading={loading("plan")}
              loadingText="Guardando…"
              disabled={locked || planChoice === u.customPlan}
            >
              Guardar plan
            </Button>
          </Section>

          <Section title="Suscripción" description="La actualiza Stripe cuando la cuenta paga o cambia su tarjeta. Aquí solo se consulta.">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-3">
              <Item label="Plan">{u.planName}</Item>
              <Item label="Estado">
                <span className={cn("inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium", STATUS_STYLE[u.subStatus])}>{STATUS_LABEL[u.subStatus]}</span>
              </Item>
              <Item label="Periodo">{u.billing ? BILLING_LABEL[u.billing] : "—"}</Item>
              <Item label="Renovación">{u.renewsOn ? fmtDate(Date.parse(u.renewsOn)) : "—"}</Item>
              <Item label="Monto">{u.amount ? `$${Number(u.amount).toLocaleString("es-MX")} MXN` : "—"}</Item>
              {u.note && <Item label="Nota">{u.note}</Item>}
            </dl>
            <div className="mt-4 flex items-center justify-between gap-4 rounded-xl bg-white px-4 ring-1 ring-ink/5">
              <div className="min-w-0 py-2">
                <p id={`cortesia-${u.id}`} className="text-sm font-medium text-ink">Cuenta de cortesía</p>
                <p className="text-xs text-muted-foreground">Sin cobro; no cuenta en el ingreso.</p>
              </div>
              <div className="flex items-center gap-2">
                {loading("courtesy") && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-hidden />}
                <Switch checked={courtesy} onCheckedChange={toggleCourtesy} disabled={locked} aria-labelledby={`cortesia-${u.id}`} />
              </div>
            </div>
          </Section>

          <Section title="Tienda" description={`${u.status === "published" ? "Publicada" : "En borrador"} · ${u.isOpen ? "Recibe pedidos" : "Pedidos cerrados"}${u.pausedUntil ? " · En pausa" : ""}`}>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => state("orders", { isOpen: !u.isOpen }, u.isOpen ? "Pedidos cerrados." : "Pedidos abiertos.")}
                loading={loading("orders")}
                loadingText={u.isOpen ? "Cerrando…" : "Abriendo…"}
                disabled={locked}
              >
                {u.isOpen ? "Cerrar pedidos" : "Abrir pedidos"}
              </Button>
              {u.pausedUntil && (
                <Button size="sm" variant="secondary" onClick={() => state("pause", { resumePause: true }, "Pausa reactivada.")} loading={loading("pause")} loadingText="Reactivando…" disabled={locked}>
                  Reactivar pausa
                </Button>
              )}
              {u.status === "published" ? (
                <Button size="sm" variant="danger" onClick={() => setConfirm(true)} loading={loading("publish")} loadingText="Despublicando…" disabled={locked}>
                  Despublicar tienda
                </Button>
              ) : (
                <Button size="sm" variant="secondary" onClick={() => state("publish", { status: "published" }, "Tienda publicada.")} loading={loading("publish")} loadingText="Publicando…" disabled={locked}>
                  Publicar tienda
                </Button>
              )}
            </div>
          </Section>

          <Section title="Límites especiales" description="Vacío = el del plan. Se aplican encima del plan de la tienda.">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Field label="Productos" htmlFor={`lp-${u.id}`}>
                <Input id={`lp-${u.id}`} inputMode="numeric" value={lim.products} onChange={setL("products")} placeholder="Plan" disabled={locked} />
              </Field>
              <Field label="Categorías" htmlFor={`lc-${u.id}`}>
                <Input id={`lc-${u.id}`} inputMode="numeric" value={lim.categories} onChange={setL("categories")} placeholder="Plan" disabled={locked} />
              </Field>
              <Field label="Fotos por producto" htmlFor={`li-${u.id}`}>
                <Input id={`li-${u.id}`} inputMode="numeric" value={lim.imagesPerProduct} onChange={setL("imagesPerProduct")} placeholder="Plan" disabled={locked} />
              </Field>
            </div>
            <Button className="mt-3" size="sm" variant="secondary" onClick={() => exec("limits", () => setLimits(u.id, lim), "Límites guardados.")} loading={loading("limits")} loadingText="Guardando…" disabled={locked}>
              Guardar límites
            </Button>
          </Section>

          <section className="border-t border-ink/10 pt-2">
            <button
              type="button"
              onClick={() => setManualOpen((v) => !v)}
              aria-expanded={manualOpen}
              aria-controls={`manual-${u.id}`}
              className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg text-left text-sm font-medium text-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/20"
            >
              Edición manual de la suscripción (avanzado)
              <ChevronDown className={cn("size-4 shrink-0 transition-transform", manualOpen && "rotate-180")} aria-hidden />
            </button>
            {manualOpen && <ManualForm key={manualKey} u={u} busy={loading("manual")} locked={locked} exec={exec} />}
          </section>

          <Section title="Eliminar cuenta" description="Borra para siempre la tienda, los productos, las fotos, las estadísticas y el usuario. No se puede deshacer.">
            {u.deleteBlocked ? (
              <p className="text-sm text-muted-foreground">{u.deleteBlocked}</p>
            ) : (
              <Button size="sm" variant="danger" onClick={() => setDelOpen(true)} disabled={locked}>
                Eliminar cuenta
              </Button>
            )}
          </Section>
        </div>
      )}
      {dialog}
      <DeleteAccountDialog u={u} open={delOpen} onOpenChange={setDelOpen} busy={loading("delete")} exec={exec} />
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={`¿Despublicar ${u.name}?`}
        description="Su catálogo dejará de ser público hasta que se vuelva a publicar."
        confirmLabel="Despublicar"
        loadingLabel="Despublicando…"
        onConfirm={async () => {
          await state("publish", { status: "draft" }, "Tienda despublicada.");
        }}
      />
    </div>
  );
}
