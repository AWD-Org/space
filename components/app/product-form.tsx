"use client";

import { LockedHint } from "./upgrade-hint";
import type { UpgradeInfo } from "@/lib/plan";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, ArrowRight, Check, Plus, Trash2, X } from "lucide-react";
import { toast } from "@/lib/toast";
import { safe } from "@/lib/client/safe-action";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { MoneyInput } from "@/components/ui/money-input";
import { Field } from "@/components/ui/field";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Segmented } from "@/components/ui/segmented";
import { Switch } from "@/components/ui/switch";
import { deleteProduct, saveProduct } from "@/lib/actions/product";
import { createCategory } from "@/lib/actions/category";
import { centsToInput, parsePriceInput } from "@/lib/format";
import { categoryNameSchema, firstError, productFormSchema, productOptionsSchema, type ProductFormValues } from "@/lib/validators";
import type { Category, ImageRef, Product, ProductOption } from "@/lib/types";
import { OptionsEditor } from "./options-editor";
import { ImageUploader } from "./image-uploader";
import { SaveBar } from "./save-bar";

export function ProductForm({
  product,
  categories: initialCategories,
  maxImages,
  categoryLimit,
  upgrade = null,
  compact,
  onSaved,
}: {
  product?: Product;
  categories: Category[];
  maxImages: number;
  categoryLimit: number;
  upgrade?: UpgradeInfo | null;
  /** Versión corta para el onboarding. */
  compact?: boolean;
  onSaved?: (id: string) => void;
}) {
  const router = useRouter();
  const [images, setImages] = React.useState<ImageRef[]>(product?.images ?? []);
  const [options, setOptions] = React.useState<ProductOption[]>(product?.options ?? []);
  const [categories, setCategories] = React.useState(initialCategories);
  const [uploading, setUploading] = React.useState(false);
  const [saving, setSaving] = React.useState<null | "save" | "another">(null);
  const [error, setError] = React.useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const [newCat, setNewCat] = React.useState<null | { value: string; error: string | null; busy: boolean }>(null);

  const initial: ProductFormValues = {
    name: product?.name ?? "",
    price: centsToInput(product?.price),
    priceFrom: product?.priceFrom ?? false,
    description: product?.description ?? "",
    categoryId: product?.categoryId ?? null,
    availability: product?.availability ?? "available",
    visible: product?.visible ?? true,
    stock: product?.stock != null ? String(product.stock) : "",
  };
  const {
    register,
    control,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors, isDirty },
  } = useForm<ProductFormValues>({ resolver: zodResolver(productFormSchema), mode: "onTouched", defaultValues: initial });
  const imageKey = (list: ImageRef[]) => list.map((i) => i.path).join("|");
  const baselineImages = React.useRef(imageKey(product?.images ?? []));
  const optKey = (list: ProductOption[]) => JSON.stringify(list);
  const baselineOptions = React.useRef(optKey(product?.options ?? []));
  const changed = isDirty || imageKey(images) !== baselineImages.current || optKey(options) !== baselineOptions.current;
  function discard() {
    reset(initial);
    setImages(product?.images ?? []);
    setOptions(product?.options ?? []);
    setNewCat(null);
  }
  const name = watch("name");
  const description = watch("description");
  const categoryId = watch("categoryId");

  async function persist(v: ProductFormValues, another: boolean) {
    setError(null);
    if (uploading) return toast.info("Espera a que terminen de subir las fotos.");
    const optCheck = productOptionsSchema.safeParse(options);
    if (!optCheck.success) return setError(firstError(optCheck.error));
    setSaving(another ? "another" : "save");
    const res = await toast.task(() => safe(() => saveProduct({
      id: product?.id,
      name: v.name,
      description: v.description,
      price: parsePriceInput(v.price),
      priceFrom: v.priceFrom,
      availability: v.availability,
      visible: v.visible,
      categoryId: v.categoryId,
      images,
      options,
      stock: options.length === 1 || !v.stock.trim() ? null : Number(v.stock.trim()),
    })), { loading: "Guardando producto…", showError: false, success: product ? "Cambios guardados." : "Producto agregado a tu catálogo." });
    setSaving(null);
    if (!res.ok) return setError(res.error);
    if (onSaved) return onSaved(res.data!.id);
    if (another) {
      router.replace("/app/productos/nuevo?otro=" + Date.now());
      router.refresh();
    } else {
      router.push("/app/productos");
      router.refresh();
    }
  }

  const invalid = () => {
    setError(null);
    toast.warning("Revisa los campos marcados en rojo.");
  };
  const submitSave = handleSubmit((v) => persist(v, false), invalid);
  const submitAnother = handleSubmit((v) => persist(v, true), invalid);

  async function remove() {
    if (!product) return;
    const res = await toast.task(() => safe(() => deleteProduct(product.id)), { loading: "Borrando producto…", success: "Producto borrado." });
    if (!res.ok) return;
    router.push("/app/productos");
    router.refresh();
  }

  async function addCategory() {
    if (!newCat) return;
    const parsed = categoryNameSchema.safeParse(newCat.value);
    if (!parsed.success) return setNewCat({ ...newCat, error: parsed.error.issues[0]?.message ?? "Revisa el nombre." });
    setNewCat({ ...newCat, busy: true, error: null });
    const res = await safe(() => createCategory(parsed.data));
    if (!res.ok) return setNewCat({ value: newCat.value, busy: false, error: res.error });
    setCategories((c) => [...c, res.data!]);
    setValue("categoryId", res.data!.id, { shouldDirty: true });
    setNewCat(null);
    toast.success(`Categoría “${res.data!.name}” creada.`);
  }

  return (
    <>
    <form onSubmit={submitSave} className="space-y-6" noValidate>
      {!compact && (
        <div className="flex items-center justify-between gap-3">
          <Link href="/app/productos" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-ink">
            <ArrowLeft className="h-4 w-4" />
            Productos
          </Link>
          {product && (
            <Button type="button" variant="danger" size="sm" onClick={() => setConfirmDelete(true)}>
              <Trash2 />
              Borrar
            </Button>
          )}
        </div>
      )}
      {!compact && <h1 className="font-display text-[1.75rem] font-semibold leading-tight text-ink sm:text-3xl">{product ? "Editar producto" : "Nuevo producto"}</h1>}

      <section className="space-y-6 rounded-2xl bg-white p-5 ring-1 ring-ink/5 sm:p-6">
        <div>
          <p className="mb-2 text-sm font-medium text-ink">Fotos</p>
          <ImageUploader value={images} onChange={setImages} max={compact ? 1 : maxImages} onBusyChange={setUploading} upgradeMessage={!compact && upgrade ? `Llegaste a ${maxImages} fotos por producto. Mejora a ${upgrade.name} para subir hasta ${upgrade.imagesPerProduct}.` : null} />
        </div>

        <Field label="Nombre" htmlFor="p-name" counter={`${name.length}/60`} error={errors.name?.message}>
          <Input id="p-name" {...register("name")} aria-invalid={!!errors.name} maxLength={60} autoCapitalize="sentences" enterKeyHint="next" placeholder="Ej. Brownie de nuez" />
        </Field>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Precio" htmlFor="p-price" error={errors.price?.message} hint="En pesos mexicanos (MXN). Déjalo vacío si prefieres que te pregunten.">
            <Controller control={control} name="price" render={({ field }) => <MoneyInput id="p-price" value={field.value} onChange={field.onChange} onBlur={field.onBlur} aria-invalid={!!errors.price} />} />
          </Field>
          <label className="flex items-center justify-between gap-3 self-start rounded-xl bg-cloud px-4 py-3 sm:mt-7">
            <span>
              <span className="block text-sm font-medium text-ink">Es precio “desde”</span>
              <span className="block text-sm text-muted-foreground">Cuando cambia por tamaño o sabor.</span>
            </span>
            <Controller control={control} name="priceFrom" render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} aria-label="Es precio desde" />} />
          </label>
        </div>

        {!compact && (
          <Field label="Descripción" htmlFor="p-desc" counter={`${description.length}/400`} error={errors.description?.message} hint="Qué incluye, tamaños, sabores o cuánto tardas en tenerlo.">
            <Textarea id="p-desc" enterKeyHint="enter" autoCapitalize="sentences" {...register("description")} aria-invalid={!!errors.description} maxLength={400} />
          </Field>
        )}
      </section>

      {!compact && (
        <section className="rounded-2xl bg-white p-5 ring-1 ring-ink/5 sm:p-6">
          <h2 className="mb-4 font-display text-lg font-semibold text-ink">Opciones</h2>
          <OptionsEditor value={options} onChange={setOptions} hasPrice={parsePriceInput(watch("price") ?? "") != null} />
        </section>
      )}

      {!compact && (
        <section className="space-y-6 rounded-2xl bg-white p-5 ring-1 ring-ink/5 sm:p-6">
          <div>
            <p className="mb-2 text-sm font-medium text-ink">Disponibilidad</p>
            <Controller
              control={control}
              name="availability"
              render={({ field }) => (
                <Segmented
                  label="Disponibilidad"
                  value={field.value}
                  onChange={field.onChange}
                  options={[
                    { value: "available", label: "Disponible" },
                    { value: "onrequest", label: "Sobre pedido" },
                    { value: "soldout", label: "Agotado" },
                  ]}
                />
              )}
            />
          </div>

          {options.length !== 1 && (
            <Field
              label="Stock (opcional)"
              htmlFor="p-stock"
              error={errors.stock?.message}
              hint={
                options.length > 1
                  ? "Unidades en total, sumando todas las opciones. Déjalo vacío si no quieres llevar la cuenta."
                  : "Cuántas unidades tienes. Quien compra ve cuántas quedan y se agota solo al llegar a 0. Déjalo vacío si no quieres llevar la cuenta."
              }
            >
              <Input id="p-stock" {...register("stock")} aria-invalid={!!errors.stock} inputMode="numeric" autoComplete="off" maxLength={5} placeholder="Sin cuenta" className="sm:max-w-40" />
            </Field>
          )}

          <Field label="Categoría" htmlFor={newCat ? "p-newcat" : "p-cat"} error={newCat?.error}>
            {newCat ? (
              <div className="flex gap-2">
                <Input
                  id="p-newcat"
                  autoFocus
                  value={newCat.value}
                  onChange={(e) => setNewCat({ ...newCat, value: e.target.value, error: null })}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void addCategory();
                    }
                    if (e.key === "Escape") setNewCat(null);
                  }}
                  maxLength={30}
                  autoCapitalize="words"
                  enterKeyHint="done"
                  placeholder="Ej. Postres, Pulseras, Bebidas"
                  aria-invalid={!!newCat.error}
                />
                <Button type="button" className="h-12 shrink-0 px-4" onClick={addCategory} loading={newCat.busy} aria-label="Crear categoría">
                  <Check aria-hidden />
                  <span className="hidden sm:inline">Crear</span>
                </Button>
                <Button type="button" variant="secondary" size="iconLg" className="shrink-0" onClick={() => setNewCat(null)} disabled={newCat.busy} aria-label="Cancelar">
                  <X aria-hidden />
                </Button>
              </div>
            ) : (
              <div className="flex gap-2">
                <Select id="p-cat" value={categoryId ?? ""} onChange={(e) => setValue("categoryId", e.target.value || null, { shouldDirty: true })}>
                  <option value="">Sin categoría</option>
                  {categories
                    .filter((c) => !c.planLocked || c.id === categoryId)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                        {c.planLocked ? " (fuera de tu plan)" : ""}
                      </option>
                    ))}
                </Select>
                {categories.filter((c) => !c.planLocked).length < categoryLimit ? (
                  <Button type="button" variant="secondary" className="h-12 shrink-0" onClick={() => setNewCat({ value: "", error: null, busy: false })}>
                    <Plus aria-hidden /> Nueva
                  </Button>
                ) : (
                  !compact && (
                    <LockedHint align="end" showPlansLink={!!upgrade} className="h-12 shrink-0 rounded-xl bg-cloud" message={upgrade ? `Llegaste a ${categoryLimit} categorías. Mejora a ${upgrade.name} para tener hasta ${upgrade.categories}.` : `Llegaste al máximo de ${categoryLimit} categorías de tu plan.`}>
                      Nueva
                    </LockedHint>
                  )
                )}
              </div>
            )}
          </Field>

          <label className="flex items-center justify-between gap-3 rounded-xl bg-cloud px-4 py-3">
            <span>
              <span className="block text-sm font-medium text-ink">Mostrar en el catálogo</span>
              <span className="block text-sm text-muted-foreground">Apágalo para guardarlo sin que se vea.</span>
            </span>
            <Controller control={control} name="visible" render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} aria-label="Mostrar en el catálogo" />} />
          </label>
        </section>
      )}

      {error && (
        <p role="alert" className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </p>
      )}

      {product && !compact && <SaveBar dirty={changed} saving={saving !== null} onDiscard={discard} />}

      <div className={compact ? "" : product ? "hidden" : "sticky bottom-20 z-20 -mx-3 flex flex-wrap gap-2 bg-gradient-to-t from-background via-background to-transparent px-3 pb-2 pt-6 sm:static sm:mx-0 sm:bg-none sm:p-0 lg:bottom-0"}>
        {compact ? (
          <Button type="submit" size="lg" className="group h-14 w-full text-base" loading={uploading || saving === "save"} loadingText={uploading ? "Subiendo fotos…" : "Guardando…"} disabled={saving !== null}>
            Guardar y seguir
            <ArrowRight className="transition-transform duration-300 group-hover:translate-x-1" aria-hidden />
          </Button>
        ) : (
          <Button type="submit" size="lg" className="flex-1 sm:flex-none" loading={uploading || saving === "save"} loadingText={uploading ? "Subiendo fotos…" : "Guardando…"} disabled={saving !== null}>
            {product ? "Guardar cambios" : "Guardar producto"}
          </Button>
        )}
        {!product && !compact && (
          <Button type="button" variant="secondary" size="lg" loading={saving === "another"} loadingText="Guardando…" disabled={saving !== null || uploading} onClick={submitAnother}>
            Guardar y otro
          </Button>
        )}
      </div>
    </form>
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`¿Borrar “${product?.name ?? ""}”?`}
        description="No se puede deshacer."
        confirmLabel="Sí, borrar"
        onConfirm={async () => {
          await remove();
        }}
      />
    </>
  );
}
