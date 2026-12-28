"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useReauth } from "@/components/admin/reauth";
import { deleteAccountAsAdmin, lookupAccount, type AccountPreview } from "@/lib/actions/admin";
import { safe } from "@/lib/client/safe-action";
import { toast } from "@/lib/toast";
import { STATUS_LABEL } from "@/lib/admin-labels";
import type { SubscriptionStatus } from "@/lib/types";

/** Borrado de cuentas por correo: primero se ve qué se borraría, luego se confirma escribiendo el correo (y el código 2FA si hace falta). */
export function DeleteAccount() {
  const router = useRouter();
  const { guarded, dialog } = useReauth();
  const [email, setEmail] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [preview, setPreview] = React.useState<AccountPreview | null>(null);
  const [busy, setBusy] = React.useState<"look" | "delete" | null>(null);
  const [pending, startTransition] = React.useTransition();

  async function look(e: React.FormEvent) {
    e.preventDefault();
    setBusy("look");
    setPreview(null);
    setConfirm("");
    const res = await safe(() => lookupAccount(email));
    setBusy(null);
    if (!res.ok) return toast.error(res.error);
    setPreview(res.data ?? null);
  }

  async function remove() {
    if (!preview) return;
    setBusy("delete");
    const res = await guarded(() => deleteAccountAsAdmin(preview.email, confirm));
    if (!res.ok) {
      setBusy(null);
      return toast.error(res.error);
    }
    toast.success(`Cuenta ${preview.email} eliminada.`);
    setPreview(null);
    setEmail("");
    setConfirm("");
    // El spinner sigue hasta que llegan los datos nuevos.
    startTransition(() => router.refresh());
    setBusy(null);
  }

  const working = busy !== null || pending;
  const store = preview?.store;
  const matches = preview && confirm.trim().toLowerCase() === preview.email;

  return (
    <details className="mt-6 rounded-2xl bg-white ring-1 ring-ink/10">
      <summary className="flex min-h-11 cursor-pointer items-center px-5 text-sm font-medium text-ink">Eliminar cuenta (borra todo para siempre)</summary>
      <div className="space-y-4 border-t border-ink/10 px-5 pb-5 pt-4">
        <p className="text-xs text-muted-foreground">Busca por correo y revisa qué se borraría antes de confirmar. Se borran la tienda, los productos, las categorías, las fotos, las estadísticas y el usuario. No se puede deshacer. Pide tu código 2FA si pasaron más de 5 minutos.</p>
        <form onSubmit={look} className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <Field label="Correo de la cuenta" htmlFor="del-email">
              <Input id="del-email" type="email" inputMode="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} disabled={working} />
            </Field>
          </div>
          <Button type="submit" variant="secondary" loading={busy === "look"} loadingText="Buscando…" disabled={working || !email.trim()}>
            Buscar
          </Button>
        </form>
        {preview && (
          <div className="space-y-3 rounded-xl bg-cloud p-4 text-sm" role="region" aria-label="Qué se borraría">
            <p className="font-medium text-ink">{preview.email}</p>
            {store ? (
              <p className="text-muted-foreground">
                Tienda «{store.name}» (/{store.slug}), {store.status === "published" ? "publicada" : "borrador"}, {store.products} {store.products === 1 ? "producto" : "productos"}, {store.categories} {store.categories === 1 ? "categoría" : "categorías"}. Plan {store.planName}, suscripción {STATUS_LABEL[store.subStatus as SubscriptionStatus] ?? store.subStatus}
                {store.courtesy ? " (cortesía)" : ""}.
              </p>
            ) : (
              <p className="text-muted-foreground">Solo tiene usuario, sin tienda.</p>
            )}
            {preview.blocked ? (
              <p role="alert" className="font-medium text-red-700">{preview.blocked}</p>
            ) : (
              <>
                <Field label="Escribe el correo para confirmar" htmlFor="del-confirm">
                  <Input id="del-confirm" type="email" inputMode="email" autoComplete="off" value={confirm} onChange={(e) => setConfirm(e.target.value)} disabled={working} />
                </Field>
                <Button type="button" variant="danger" onClick={remove} disabled={!matches || working} loading={busy === "delete" || pending} loadingText="Eliminando…">
                  Eliminar para siempre
                </Button>
              </>
            )}
          </div>
        )}
      </div>
      {dialog}
    </details>
  );
}
