"use client";

import { LockedHint } from "./upgrade-hint";
import type { UpgradeInfo } from "@/lib/plan";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowDown, ArrowUp, Lock, Power, Trash2 } from "lucide-react";
import { toast } from "@/lib/toast";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { safe } from "@/lib/client/safe-action";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { categoryFormSchema, categoryNameSchema, type CategoryFormValues } from "@/lib/validators";
import { createCategory, deleteCategory, renameCategory, reorderCategories, setCategoryLock } from "@/lib/actions/category";
import type { Category } from "@/lib/types";

export function CategoriesSheet({ open, onOpenChange, categories, limit, upgrade = null }: { open: boolean; onOpenChange: (o: boolean) => void; categories: Category[]; limit: number; upgrade?: UpgradeInfo | null }) {
  const router = useRouter();
  const [list, setList] = React.useState(categories);
  const [toDelete, setToDelete] = React.useState<Category | null>(null);
  const [renameError, setRenameError] = React.useState<{ id: string; message: string } | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    setError: setFieldError,
    formState: { errors, isSubmitting },
  } = useForm<CategoryFormValues>({ resolver: zodResolver(categoryFormSchema), mode: "onSubmit", defaultValues: { name: "" } });
  React.useEffect(() => setList(categories), [categories]);
  const lockedCount = list.filter((c) => c.planLocked).length;
  const activeCount = list.length - lockedCount;
  const canActivate = activeCount < limit;

  async function changeLock(c: Category, locked: boolean) {
    const res = await safe(() => setCategoryLock(c.id, locked));
    if (!res.ok) return toast.error(res.error);
    setList((l) => l.map((x) => (x.id === c.id ? { ...x, planLocked: locked } : x)));
    toast.success(locked ? `“${c.name}” quedó fuera de tu plan.` : `“${c.name}” ya está en tu plan.`);
    router.refresh();
  }

  const add = handleSubmit(async (v) => {
    const res = await safe(() => createCategory(v.name));
    if (!res.ok) return setFieldError("name", { message: res.error }, { shouldFocus: true });
    reset({ name: "" });
    setList((l) => [...l, res.data!]);
    toast.success(`Categoría “${res.data!.name}” creada.`);
    router.refresh();
  });

  async function rename(id: string, value: string) {
    const current = list.find((c) => c.id === id);
    if (!current || current.name === value.trim()) return setRenameError(null);
    const parsed = categoryNameSchema.safeParse(value);
    if (!parsed.success) return setRenameError({ id, message: parsed.error.issues[0]?.message ?? "Revisa el nombre." });
    setRenameError(null);
    const res = await safe(() => renameCategory(id, value));
    if (!res.ok) toast.error(res.error);
    router.refresh();
  }

  async function remove(c: Category) {
    setList((l) => l.filter((x) => x.id !== c.id));
    const res = await safe(() => deleteCategory(c.id));
    if (!res.ok) toast.error(res.error);
    router.refresh();
  }

  async function move(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= list.length) return;
    const next = [...list];
    [next[i], next[j]] = [next[j], next[i]];
    setList(next);
    const res = await safe(() => reorderCategories(next.map((c) => c.id)));
    if (!res.ok) toast.error(res.error);
    router.refresh();
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent title="Categorías" description={`Agrupan tu catálogo en pestañas. Hasta ${limit}.`} side="bottom">
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-6 pt-4 sm:px-6">
          {lockedCount > 0 && (
            <p role="status" className="mb-3 rounded-xl bg-cloud px-3 py-2 text-sm text-ink">
              Tu plan cubre {limit} categorías activas y {lockedCount} {lockedCount === 1 ? "quedó fuera" : "quedaron fuera"}. No se ven en tu catálogo y sus productos aparecen sin categoría. Desactiva otra para activar una de ellas, o mejora tu plan.
            </p>
          )}
          {list.length > 0 && (
            <ul className="space-y-2">
              {list.map((c, i) => (
                <li key={c.id} className="flex items-center gap-2">
                  <div className="min-w-0 flex-1">
                    {c.planLocked && (
                      <p className="mb-1 flex items-center gap-1 text-xs text-muted-foreground">
                        <Lock className="h-3.5 w-3.5" aria-hidden /> Fuera de tu plan
                      </p>
                    )}
                    <Input defaultValue={c.name} onBlur={(e) => rename(c.id, e.target.value)} aria-label={`Nombre de la categoría ${c.name}`} autoCapitalize="words" enterKeyHint="done" aria-invalid={renameError?.id === c.id} className="h-11" />
                    {renameError?.id === c.id && (
                      <p role="alert" className="mt-1 text-sm text-destructive">
                        {renameError.message}
                      </p>
                    )}
                  </div>
                  {c.planLocked ? (
                    <Button type="button" variant="ghost" size="icon" onClick={() => changeLock(c, false)} disabled={!canActivate} aria-label={`Activar en mi plan: ${c.name}`} title={canActivate ? "Activar en mi plan" : "No hay lugar en tu plan: desactiva otra categoría o mejora tu plan"}>
                      <Power />
                    </Button>
                  ) : (
                    lockedCount > 0 && (
                      <Button type="button" variant="ghost" size="icon" onClick={() => changeLock(c, true)} aria-label={`Desactivar para liberar lugar: ${c.name}`} title="Desactivar para liberar lugar">
                        <Lock />
                      </Button>
                    )
                  )}
                  <Button type="button" variant="ghost" size="icon" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Subir ${c.name}`}>
                    <ArrowUp />
                  </Button>
                  <Button type="button" variant="ghost" size="icon" onClick={() => move(i, 1)} disabled={i === list.length - 1} aria-label={`Bajar ${c.name}`}>
                    <ArrowDown />
                  </Button>
                  <Button type="button" variant="danger" size="icon" onClick={() => setToDelete(c)} aria-label={`Borrar ${c.name}`}>
                    <Trash2 />
                  </Button>
                </li>
              ))}
            </ul>
          )}
          {activeCount < limit ? (
            <form onSubmit={add} className="mt-4 flex items-start gap-2" noValidate>
              <Field label="Nueva categoría" className="min-w-0 flex-1" error={errors.name?.message}>
                <Input {...register("name")} placeholder="Ej. Postres, Pulseras, Bebidas" autoCapitalize="words" enterKeyHint="done" aria-invalid={!!errors.name} maxLength={30} className="h-11" />
              </Field>
              <Button type="submit" className="mt-[1.625rem]" loading={isSubmitting} loadingText="Agregando…">
                Agregar
              </Button>
            </form>
          ) : (
            <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
              <LockedHint
                showPlansLink={!!upgrade}
                className="bg-cloud"
                message={upgrade ? `Llegaste a ${limit} categorías. Mejora a ${upgrade.name} para tener hasta ${upgrade.categories}.` : `Llegaste al máximo de ${limit} categorías de tu plan.`}
              >
                Nueva categoría
              </LockedHint>
              <span>Llegaste a {limit} categorías, el máximo de tu plan.</span>
            </div>
          )}
        </div>
      </SheetContent>
      <ConfirmDialog
        open={Boolean(toDelete)}
        onOpenChange={(o) => !o && setToDelete(null)}
        title={`¿Borrar “${toDelete?.name ?? ""}”?`}
        description="Sus productos quedan sin categoría."
        confirmLabel="Sí, borrar"
        onConfirm={async () => {
          if (toDelete) await remove(toDelete);
        }}
      />
    </Sheet>
  );
}
