"use client";

import { LockedHint } from "./upgrade-hint";
import type { UpgradeInfo } from "@/lib/plan";
import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, TouchSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Check, ChevronDown, Copy, Eye, EyeOff, Lock, Power, FileSpreadsheet, FolderInput, GripVertical, Loader2, Minus, MoreVertical, Boxes, CircleDollarSign, PackageCheck, PackageX, Pencil, Plus, Tags, Trash2 } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Select } from "@/components/ui/select";
import { toast } from "@/lib/toast";
import { safe } from "@/lib/client/safe-action";
import { Button } from "@/components/ui/button";
import { bulkProducts, duplicateProduct, reorderProducts, setAvailability, setPlanLock, syncPlanLimits, type BulkOp } from "@/lib/actions/product";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { formatPrice } from "@/lib/format";
import { isSoldOut } from "@/lib/options";
import { stockLabel } from "@/lib/stock";
import type { Availability, Category, Product } from "@/lib/types";
import { cn } from "@/lib/utils";
import dynamic from "next/dynamic";

// Las hojas se descargan la primera vez que se abren: la lista abre más rápido y bloquea menos el hilo principal.
const CategoriesSheet = dynamic(() => import("./categories-sheet").then((m) => m.CategoriesSheet), { ssr: false });
const ImportSheet = dynamic(() => import("./import-sheet").then((m) => m.ImportSheet), { ssr: false });
const StockSheet = dynamic(() => import("./stock-sheet").then((m) => m.StockSheet), { ssr: false });

function Row({
  product,
  category,
  selected,
  onToggle,
  onAvailability,
  onStock,
  onVisible,
  onDuplicate,
  onDelete,
  onPlanLock,
  overPlan,
  canActivate,
  duplicating,
}: {
  product: Product;
  category?: string;
  selected: boolean;
  onToggle: () => void;
  onAvailability: (a: Availability) => void;
  onStock: () => void;
  onVisible: (v: boolean) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  /** Activa (false) o desactiva (true) el producto por el plan. */
  onPlanLock: (locked: boolean) => void;
  /** El catálogo tiene más productos que los que cubre el plan. */
  overPlan: boolean;
  /** Hay lugar en el plan para activar un producto más. */
  canActivate: boolean;
  duplicating: boolean;
}) {
  const router = useRouter();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: product.id });
  const locked = Boolean(product.planLocked);
  const soldOut = product.availability === "soldout";
  const out = isSoldOut(product);
  const stock = stockLabel(product);
  const body = (
    <>
      <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl skeleton-img">
        {product.images[0] && <Image src={product.images[0].url} alt="" fill sizes="56px" className={cn("object-cover", soldOut && "opacity-60")} />}
      </div>
      <div className="min-w-0">
        <p className="line-clamp-2 font-medium leading-snug text-ink">{product.name}</p>
        <p className="flex flex-wrap items-center gap-x-1.5 text-sm text-muted-foreground">
          <span className="tabular-nums">{formatPrice(product.price, product.priceFrom)}</span>
          {category && <span>· {category}</span>}
          {out && <span className="font-medium text-[#9A3412]">· Agotado</span>}
          {stock && !(out && stock === "Sin stock") && <span className="tabular-nums">· {stock}</span>}
          {locked ? (
            <span className="inline-flex items-center gap-1 font-medium text-[#9A3412]">
              · <Lock className="h-3.5 w-3.5" aria-hidden /> Fuera de tu plan
            </span>
          ) : (
            !product.visible && (
              <span className="inline-flex items-center gap-1">
                · <EyeOff className="h-3.5 w-3.5" aria-hidden /> Oculto
              </span>
            )
          )}
        </p>
      </div>
    </>
  );
  const tool = "grid h-11 w-11 shrink-0 place-items-center rounded-full outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary";
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn("bg-white py-3 pr-1 transition-colors sm:pr-2", locked && "bg-cloud/60", isDragging && "relative z-10 rounded-xl shadow-lg", selected && "bg-primary/[0.04]", duplicating && "pointer-events-none opacity-60")}
    >
      <div className="flex items-center gap-1 sm:gap-2">
        <CheckBox checked={selected} onChange={onToggle} label={`Elegir ${product.name}`} />
        <button type="button" className="grid h-11 w-11 shrink-0 touch-none cursor-grab place-items-center text-slate active:cursor-grabbing" aria-label={`Mover ${product.name}`} {...attributes} {...listeners}>
          <GripVertical className="h-5 w-5" />
        </button>
        <Link href={`/app/productos/${product.id}`} className="flex min-w-0 flex-1 items-center gap-3">
          {body}
        </Link>
        {/* Lo de todos los días va en la misma línea: «Vendí» siempre; agotado y ocultar como íconos desde tablet (en móvil, en el menú). */}
        <button type="button" data-tour="prod-sold" onClick={onStock} aria-label={`Vendí ${product.name}`} title="Registrar una venta" className={cn(tool, "bg-primary text-white hover:bg-primary/90 sm:flex sm:w-auto sm:flex-row sm:gap-1.5 sm:px-3.5 sm:text-sm sm:font-medium")}>
          <CircleDollarSign className="h-5 w-5 sm:h-4 sm:w-4" aria-hidden />
          <span className="hidden sm:inline">Vendí</span>
        </button>
        <button type="button" onClick={() => onAvailability(soldOut ? "available" : "soldout")} aria-label={`${soldOut ? "Marcar disponible" : "Marcar agotado"}: ${product.name}`} title={soldOut ? "Marcar disponible" : "Marcar agotado"} className={cn(tool, "hidden text-slate hover:bg-cloud hover:text-ink sm:grid")}>
          {soldOut ? <PackageCheck className="h-5 w-5" aria-hidden /> : <PackageX className="h-5 w-5" aria-hidden />}
        </button>
        {locked ? (
          <button type="button" onClick={() => onPlanLock(false)} disabled={!canActivate} aria-label={`Activar en mi plan: ${product.name}`} title={canActivate ? "Activar en mi plan" : "No hay lugar en tu plan: desactiva otro producto o mejora tu plan"} className={cn(tool, "hidden text-slate hover:bg-cloud hover:text-ink disabled:cursor-not-allowed disabled:opacity-40 sm:grid")}>
            <Power className="h-5 w-5" aria-hidden />
          </button>
        ) : (
          <button type="button" onClick={() => onVisible(!product.visible)} aria-label={`${product.visible ? "Ocultar" : "Mostrar"}: ${product.name}`} title={product.visible ? "Ocultar del catálogo" : "Mostrar en el catálogo"} className={cn(tool, "hidden text-slate hover:bg-cloud hover:text-ink sm:grid")}>
            {product.visible ? <EyeOff className="h-5 w-5" aria-hidden /> : <Eye className="h-5 w-5" aria-hidden />}
          </button>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={`Más acciones de ${product.name}`}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-slate outline-none transition-colors hover:bg-cloud hover:text-ink focus-visible:ring-2 focus-visible:ring-primary data-[state=open]:bg-cloud"
          >
            {duplicating ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <MoreVertical className="h-5 w-5" aria-hidden />}
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem onSelect={() => router.push(`/app/productos/${product.id}`)}>
              <Pencil /> Editar
            </DropdownMenuItem>
            <DropdownMenuItem className="sm:hidden" onSelect={() => onAvailability(soldOut ? "available" : "soldout")}>
              {soldOut ? <PackageCheck /> : <PackageX />} {soldOut ? "Marcar disponible" : "Marcar agotado"}
            </DropdownMenuItem>
            {!locked && (
              <DropdownMenuItem className="sm:hidden" onSelect={() => onVisible(!product.visible)}>
                {product.visible ? <EyeOff /> : <Eye />} {product.visible ? "Ocultar del catálogo" : "Mostrar en el catálogo"}
              </DropdownMenuItem>
            )}
            {locked && (
              <DropdownMenuItem disabled={!canActivate} onSelect={() => onPlanLock(false)}>
                <Power /> {canActivate ? "Activar en mi plan" : "Sin lugar en tu plan"}
              </DropdownMenuItem>
            )}
            {!locked && overPlan && (
              <DropdownMenuItem onSelect={() => onPlanLock(true)}>
                <Lock /> Desactivar para liberar lugar
              </DropdownMenuItem>
            )}
            <DropdownMenuItem disabled={duplicating} onSelect={onDuplicate}>
              <Copy /> Duplicar
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem danger onSelect={onDelete}>
              <Trash2 /> Eliminar
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </li>
  );
}

export function ProductsManager({ products: initial, categories, limit, categoryLimit, upgrade }: { products: Product[]; categories: Category[]; limit: number; categoryLimit: number; upgrade: UpgradeInfo | null }) {
  const router = useRouter();
  const [products, setProducts] = React.useState(initial);
  const [catsOpen, setCatsOpen] = React.useState(false);
  const [importOpen, setImportOpen] = React.useState(false);
  const [picked, setPicked] = React.useState<Set<string>>(new Set());
  const [bulkBusy, setBulkBusy] = React.useState(false);
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const [toDelete, setToDelete] = React.useState<Product | null>(null);
  const [dupBusy, setDupBusy] = React.useState<string | null>(null);
  const [stockFor, setStockFor] = React.useState<Product | null>(null);
  // Una hoja se monta la primera vez que se abre y se queda montada para conservar su animación de cierre.
  const sheetsSeen = React.useRef({ stock: false, import: false, cats: false });
  const [stockOpen, setStockOpen] = React.useState(false);
  if (stockOpen) sheetsSeen.current.stock = true;
  if (importOpen) sheetsSeen.current.import = true;
  if (catsOpen) sheetsSeen.current.cats = true;
  React.useEffect(() => setProducts(initial), [initial]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  async function onDragEnd(e: DragEndEvent) {
    if (!e.over || e.active.id === e.over.id) return;
    const from = products.findIndex((p) => p.id === e.active.id);
    const to = products.findIndex((p) => p.id === e.over!.id);
    const next = arrayMove(products, from, to);
    setProducts(next);
    const res = await safe(() => reorderProducts(next.map((p) => p.id)));
    if (!res.ok) toast.error(res.error);
  }

  async function changeAvailability(id: string, a: Availability) {
    setProducts((ps) => ps.map((p) => (p.id === id ? { ...p, availability: a } : p)));
    const res = await safe(() => setAvailability(id, a));
    if (!res.ok) {
      toast.error(res.error);
      router.refresh();
    }
  }

  async function changeVisible(id: string, visible: boolean) {
    setProducts((ps) => ps.map((p) => (p.id === id ? { ...p, visible } : p)));
    const res = await safe(() => bulkProducts([id], { type: "visible", value: visible }));
    if (!res.ok) {
      toast.error(res.error);
      router.refresh();
      return;
    }
    toast.success(visible ? "Ya se ve en tu catálogo." : "Quedó oculto de tu catálogo.");
  }

  async function changePlanLock(id: string, locked: boolean) {
    const res = await safe(() => setPlanLock(id, locked));
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(locked ? "Quedó fuera del catálogo. Ya puedes activar otro." : "Ya se ve en tu catálogo.");
    router.refresh();
  }

  // Red de seguridad: si el panel ve más productos activos que el plan, el servidor deja fuera el excedente.
  const overSynced = React.useRef(false);
  React.useEffect(() => {
    const over = initial.filter((p) => !p.planLocked).length > limit || categories.filter((c) => !c.planLocked).length > categoryLimit;
    if (overSynced.current || !over) return;
    overSynced.current = true;
    void safe(() => syncPlanLimits()).then((r) => r.ok && router.refresh());
  }, [initial, limit, categories, categoryLimit, router]);

  async function removeOne() {
    if (!toDelete) return;
    const id = toDelete.id;
    const res = await toast.task(() => safe(() => bulkProducts([id], { type: "delete" })), { loading: "Eliminando producto…", success: "Producto eliminado." });
    if (!res.ok) return;
    setProducts((ps) => ps.filter((p) => p.id !== id));
    router.refresh();
  }

  async function duplicate(id: string) {
    setDupBusy(id);
    const res = await toast.task(() => safe(() => duplicateProduct(id)), {
      loading: "Duplicando producto…",
      success: "Copia creada. Quedó oculta hasta que la muestres.",
    });
    setDupBusy(null);
    if (!res.ok) return;
    router.push(`/app/productos/${res.data!.id}`);
  }

  function toggle(id: string) {
    setPicked((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  function clearPicked() {
    setPicked(new Set());
  }

  async function bulk(op: BulkOp, done: string) {
    if (picked.size === 0) return;
    setBulkBusy(true);
    const ids = [...picked];
    const res = await toast.task(() => safe(() => bulkProducts(ids, op)), {
      loading: op.type === "delete" ? "Eliminando productos…" : "Aplicando cambios…",
      success: (r) => done.replace("{n}", String(r.ok ? r.data!.count : 0)),
    });
    setBulkBusy(false);
    if (!res.ok) return;
    if (op.type === "delete") setProducts((ps) => ps.filter((p) => !picked.has(p.id)));
    clearPicked();
    router.refresh();
  }

  // Las acciones del menú son contextuales: solo aparecen las que cambian algo en lo seleccionado.
  const chosen = products.filter((p) => picked.has(p.id));
  const canSoldOut = chosen.some((p) => p.availability !== "soldout");
  const canAvailable = chosen.some((p) => p.availability === "soldout");
  const canHide = chosen.some((p) => p.visible);
  const canShow = chosen.some((p) => !p.visible);
  const lockedCount = products.filter((p) => p.planLocked).length;
  const activeCount = products.length - lockedCount;
  const atLimit = activeCount >= limit;
  const canActivate = activeCount < limit;
  const catName = new Map(categories.map((c) => [c.id, c.name]));

  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[1.75rem] font-semibold leading-tight text-ink sm:text-3xl">Productos</h1>
          <p data-tour="prod-count" className="mt-1 tabular-nums text-muted-foreground">
            {activeCount} de {limit} en tu plan
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" data-tour="prod-import" onClick={() => setImportOpen(true)}>
            <FileSpreadsheet />
            Importar
          </Button>
          <Button variant="secondary" data-tour="prod-cats" onClick={() => setCatsOpen(true)}>
            <Tags />
            Categorías
          </Button>
          {atLimit ? (
            <LockedHint
              align="end"
              showPlansLink={!!upgrade}
              className="hidden h-12 rounded-xl bg-cloud px-5 sm:inline-flex"
              message={upgrade ? `Llegaste a ${limit} productos. Mejora a ${upgrade.name} para tener hasta ${upgrade.products}.` : `Llegaste al máximo de ${limit} productos. Escríbenos a space@amoxtli.tech si necesitas más.`}
            >
              Llegaste al máximo
            </LockedHint>
          ) : (
            <Button asChild className="hidden sm:inline-flex">
              <Link href="/app/productos/nuevo">
                <Plus />
                Agregar producto
              </Link>
            </Button>
          )}
        </div>
      </div>

      {lockedCount > 0 && (
        <p className="mb-4 rounded-xl bg-[#FEF3E2] px-4 py-3 text-sm text-[#7C2D12]">
          Tu plan cubre {limit} productos activos y {lockedCount === 1 ? "1 producto quedó fuera" : `${lockedCount} productos quedaron fuera`} del catálogo. No se borró nada. Para activar uno, desactiva otro desde su menú
          {upgrade ? (
            <>
              , o <Link href="/app/cuenta" className="font-medium underline underline-offset-2">mejora a {upgrade.name}</Link> para recuperarlos.
            </>
          ) : (
            "."
          )}
        </p>
      )}

      {atLimit && lockedCount === 0 && (
        <p className="mb-4 rounded-xl bg-[#FEF3E2] px-4 py-3 text-sm text-[#7C2D12]">
          Tienes {limit} productos, el máximo de tu plan. Borra o reemplaza uno para subir otro
          {upgrade ? (
            <>
              , o <Link href="/app/cuenta" className="font-medium underline underline-offset-2">mejora a {upgrade.name}</Link> para tener hasta {upgrade.products}.
            </>
          ) : (
            "."
          )}
        </p>
      )}

      {products.length > 1 && (
        <p className="mb-3 flex items-center gap-1.5 text-[0.8rem] text-muted-foreground">
          <GripVertical className="h-3.5 w-3.5" aria-hidden />
          Arrastra los productos para cambiar el orden en que se ven en tu catálogo.
        </p>
      )}

      {products.length === 0 ? (
        <div className="rounded-2xl bg-white px-6 py-14 text-center ring-1 ring-ink/5">
          <p className="font-display text-xl font-semibold text-ink">Aquí van tus productos</p>
          <p className="mx-auto mt-2 max-w-sm text-muted-foreground">Con una foto, un nombre y un precio basta. Lo demás lo puedes agregar después.</p>
          <Button asChild className="mt-6">
            <Link href="/app/productos/nuevo">
              <Plus />
              Subir el primero
            </Link>
          </Button>
        </div>
      ) : (
        <div className="rounded-2xl bg-white px-2 ring-1 ring-ink/5 sm:px-3">
          <div className="flex h-14 items-center gap-2 border-b border-ink/5 pr-1 sm:gap-3 sm:pr-2">
            <CheckBox
              checked={picked.size === products.length ? true : picked.size > 0 ? "mixed" : false}
              onChange={() => setPicked(picked.size === products.length ? new Set() : new Set(products.map((p) => p.id)))}
              label="Seleccionar todos los productos"
            />
            <p className="min-w-0 flex-1 truncate text-sm text-muted-foreground" aria-live="polite">
              {picked.size === 0 ? "Seleccionar todo" : <span className="font-medium text-ink">{picked.size} {picked.size === 1 ? "seleccionado" : "seleccionados"}</span>}
            </p>
            {picked.size > 0 && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="secondary" size="sm" disabled={bulkBusy} className="motion-rise">
                    Acciones
                    <ChevronDown />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                  {canSoldOut && (
                    <DropdownMenuItem onSelect={() => bulk({ type: "availability", value: "soldout" }, "{n} marcados como agotados.")}>
                      <PackageX /> Marcar como agotado
                    </DropdownMenuItem>
                  )}
                  {canAvailable && (
                    <DropdownMenuItem onSelect={() => bulk({ type: "availability", value: "available" }, "{n} disponibles otra vez.")}>
                      <PackageCheck /> Volver a disponible
                    </DropdownMenuItem>
                  )}
                  {canHide && (
                    <DropdownMenuItem onSelect={() => bulk({ type: "visible", value: false }, "{n} ocultos.")}>
                      <EyeOff /> Ocultar del catálogo
                    </DropdownMenuItem>
                  )}
                  {canShow && (
                    <DropdownMenuItem onSelect={() => bulk({ type: "visible", value: true }, "{n} visibles.")}>
                      <Eye /> Mostrar en el catálogo
                    </DropdownMenuItem>
                  )}
                  {categories.some((c) => !c.planLocked) && (
                    <DropdownMenuSub>
                      <DropdownMenuSubTrigger>
                        <FolderInput /> Mover a categoría
                      </DropdownMenuSubTrigger>
                      <DropdownMenuSubContent>
                        <DropdownMenuItem onSelect={() => bulk({ type: "category", categoryId: null }, "Categoría cambiada en {n}.")}>Sin categoría</DropdownMenuItem>
                        {categories.filter((c) => !c.planLocked).map((c) => (
                          <DropdownMenuItem key={c.id} onSelect={() => bulk({ type: "category", categoryId: c.id }, "Categoría cambiada en {n}.")}>
                            {c.name}
                          </DropdownMenuItem>
                        ))}
                      </DropdownMenuSubContent>
                    </DropdownMenuSub>
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem danger onSelect={() => setConfirmDelete(true)}>
                    <Trash2 /> Eliminar
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={products.map((p) => p.id)} strategy={verticalListSortingStrategy}>
              <ul className="divide-y divide-ink/5">
                {products.map((p) => (
                  <Row
                    key={p.id}
                    product={p}
                    category={p.categoryId ? catName.get(p.categoryId) : undefined}
                    selected={picked.has(p.id)}
                    onToggle={() => toggle(p.id)}
                    onAvailability={(a) => changeAvailability(p.id, a)}
                    onStock={() => {
                      setStockFor(p);
                      setStockOpen(true);
                    }}
                    onVisible={(v) => changeVisible(p.id, v)}
                    onDuplicate={() => duplicate(p.id)}
                    onDelete={() => setToDelete(p)}
                    onPlanLock={(l) => changePlanLock(p.id, l)}
                    overPlan={lockedCount > 0}
                    canActivate={canActivate}
                    duplicating={dupBusy === p.id}
                  />
                ))}
              </ul>
            </SortableContext>
          </DndContext>
        </div>
      )}


      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`¿Eliminar ${picked.size} ${picked.size === 1 ? "producto" : "productos"}?`}
        description="Se borran con sus fotos y no se pueden recuperar."
        confirmLabel="Eliminar"
        onConfirm={async () => { await bulk({ type: "delete" }, "{n} eliminados."); }}
      />

      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(o) => !o && setToDelete(null)}
        title={toDelete ? `¿Eliminar “${toDelete.name}”?` : ""}
        description="Se borra con sus fotos y no se puede recuperar."
        confirmLabel="Eliminar"
        onConfirm={removeOne}
      />
      {sheetsSeen.current.stock && <StockSheet product={stockFor ? products.find((x) => x.id === stockFor.id) ?? stockFor : null} open={stockOpen} onOpenChange={setStockOpen} />}
      {sheetsSeen.current.import && <ImportSheet open={importOpen} onOpenChange={setImportOpen} hasProducts={products.length > 0} />}
      {sheetsSeen.current.cats && <CategoriesSheet open={catsOpen} onOpenChange={setCatsOpen} categories={categories} limit={categoryLimit} upgrade={upgrade} />}
    </>
  );
}

function CheckBox({ checked, onChange, label }: { checked: boolean | "mixed"; onChange: () => void; label: string }) {
  const on = checked === true || checked === "mixed";
  return (
    <button type="button" role="checkbox" aria-checked={checked} aria-label={label} onClick={onChange} className="group grid h-11 w-11 shrink-0 place-items-center rounded-full outline-none">
      <span
        className={cn(
          "grid h-[1.4rem] w-[1.4rem] place-items-center rounded-md ring-1 ring-inset transition-[background-color,box-shadow,transform] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-active:scale-90 group-focus-visible:ring-2 group-focus-visible:ring-primary",
          on ? "bg-primary text-white ring-primary" : "bg-white ring-border group-hover:ring-slate"
        )}
      >
        {checked === "mixed" ? <Minus className="h-3.5 w-3.5" strokeWidth={3} aria-hidden /> : checked ? <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden /> : null}
      </span>
    </button>
  );
}
