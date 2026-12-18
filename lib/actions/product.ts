"use server";

import { getDb, increment } from "@/lib/db";
import { normalizeOptions } from "@/lib/options";
import { requireUserForAction } from "@/lib/auth/session";
import { categoriesPath, getLimits, getStore, productsPath, storePath } from "@/lib/data/queries";
import { activeProducts, limitsFor } from "@/lib/plan";
import { copyImage, removeImages, ownsPath } from "@/lib/storage/server";
import { slugify } from "@/lib/slug";
import { firstError, productSchema, type ProductInput } from "@/lib/validators";
import type { ActionResult, Availability, ImageRef, Product, Store } from "@/lib/types";
import { enforcePlanLimits } from "@/lib/billing/enforce";
import { refreshStore, run, UserError } from "./helpers";

async function uniqueProductSlug(uid: string, name: string, exceptId?: string) {
  const db = await getDb();
  const base = slugify(name) || "producto";
  const existing = await db.list<Product>(productsPath(uid));
  const used = new Set(existing.filter((p) => p.id !== exceptId).map((p) => p.slug));
  if (!used.has(base)) return base;
  for (let i = 2; i < 100; i++) if (!used.has(`${base}-${i}`)) return `${base}-${i}`;
  return `${base}-${Date.now().toString(36)}`;
}

export async function saveProduct(input: ProductInput): Promise<ActionResult<{ id: string }>> {
  return run(async () => {
    const user = await requireUserForAction();
    const parsed = productSchema.safeParse(input);
    if (!parsed.success) throw new UserError(firstError(parsed.error));
    const data = parsed.data;
    const base = await getLimits();
    const db = await getDb();
    const store = await getStore(user.uid);
    if (!store) throw new UserError("Primero crea tu tienda.");
    const limits = limitsFor(base, store);
    // Al bajar de plan un producto puede tener más fotos que el nuevo tope: se pueden quitar, pero no agregar,
    // y editar el resto del producto no debe bloquearse.
    const existing = data.id ? await db.get<Product>(`${productsPath(user.uid)}/${data.id}`) : null;
    const maxImages = Math.max(limits.imagesPerProduct, existing?.images.length ?? 0);
    if (data.images.length > maxImages) {
      throw new UserError(`Cada producto puede tener hasta ${limits.imagesPerProduct} fotos en tu plan.`);
    }
    if (data.images.some((img) => !ownsPath(user.uid, img.path))) throw new UserError("Hay una foto que no es tuya.");
    if (data.categoryId) {
      const cat = await db.get<{ planLocked?: boolean }>(`${categoriesPath(user.uid)}/${data.categoryId}`);
      // Una categoría fuera del plan no se puede asignar, pero si el producto ya estaba en ella se conserva (vuelve a verse cuando la categoría se reactive).
      if (!cat || (cat.planLocked && existing?.categoryId !== data.categoryId)) data.categoryId = null;
    }
    const now = Date.now();
    const fields = {
      name: data.name,
      description: data.description,
      price: data.price,
      priceFrom: data.priceFrom && data.price != null,
      availability: data.availability,
      visible: data.visible,
      categoryId: data.categoryId,
      images: data.images.map(({ path, url }) => ({ path, url })),
      options: (data.options ?? []).map((o) => ({
        name: o.name,
        values: o.values.map((v) => ({
          label: v.label,
          ...(data.price != null && v.extra ? { extra: v.extra } : {}),
          ...(v.soldOut ? { soldOut: true } : {}),
          // El stock por valor solo existe cuando el producto tiene una única opción.
          ...((data.options ?? []).length === 1 && v.stock != null ? { stock: v.stock } : {}),
        })),
      })),
      // Con una sola opción el stock vive en cada valor; si no, en el producto. null = no se lleva la cuenta.
      stock: (data.options ?? []).length === 1 ? null : data.stock ?? null,
      updatedAt: now,
    };

    if (data.id) {
      const id = data.id;
      const current = await db.get<Product>(`${productsPath(user.uid)}/${id}`);
      if (!current) throw new UserError("Ese producto ya no existe.");
      const slug = current.name === data.name ? current.slug : await uniqueProductSlug(user.uid, data.name, id);
      await db.update(`${productsPath(user.uid)}/${id}`, { ...fields, slug });
      const kept = new Set(fields.images.map((i) => i.path));
      await removeImages(current.images.filter((i) => !kept.has(i.path)).map((i) => i.path));
      refreshStore(store.slug);
      return { id };
    }

    const id = db.newId();
    const slug = await uniqueProductSlug(user.uid, data.name);
    await db.tx(async (tx) => {
      const s = await tx.get<Store>(storePath(user.uid));
      if (!s) throw new UserError("Primero crea tu tienda.");
      const max = limitsFor(base, s).products;
      if (activeProducts(s.counts) >= max) {
        throw new UserError(`Llegaste a ${max} productos, el máximo de tu plan. Borra uno o cambia de plan para agregar otro.`);
      }
      tx.set(`${productsPath(user.uid)}/${id}`, { ...fields, slug, order: now, createdAt: now });
      tx.update(storePath(user.uid), { "counts.products": increment(1), updatedAt: now });
    });
    refreshStore(store.slug);
    return { id };
  });
}

export async function deleteProduct(id: string): Promise<ActionResult> {
  return run(async () => {
    const user = await requireUserForAction();
    const db = await getDb();
    let images: string[] = [];
    let slug = "";
    await db.tx(async (tx) => {
      const product = await tx.get<Product>(`${productsPath(user.uid)}/${id}`);
      const store = await tx.get<Store>(storePath(user.uid));
      if (!product || !store) return;
      images = product.images.map((i) => i.path);
      slug = store.slug;
      tx.delete(`${productsPath(user.uid)}/${id}`);
      tx.update(storePath(user.uid), { "counts.products": increment(-1), ...(product.planLocked ? { "counts.locked": increment(-1) } : {}), updatedAt: Date.now() });
    });
    await removeImages(images);
    refreshStore(slug);
    return undefined;
  });
}

export async function setAvailability(id: string, availability: Availability): Promise<ActionResult> {
  return run(async () => {
    const user = await requireUserForAction();
    if (!["available", "soldout", "onrequest"].includes(availability)) throw new UserError("Opción no válida.");
    const db = await getDb();
    const product = await db.get<Product>(`${productsPath(user.uid)}/${id}`);
    if (!product) throw new UserError("Ese producto ya no existe.");
    await db.update(`${productsPath(user.uid)}/${id}`, { availability, updatedAt: Date.now() });
    const store = await getStore(user.uid);
    refreshStore(store?.slug);
    return undefined;
  });
}

export async function reorderProducts(ids: string[]): Promise<ActionResult> {
  return run(async () => {
    const user = await requireUserForAction();
    const db = await getDb();
    const existing = new Set((await db.list<Product>(productsPath(user.uid))).map((p) => p.id));
    const updates = ids.filter((id) => existing.has(id)).map((id, i) => ({ path: `${productsPath(user.uid)}/${id}`, data: { order: i } }));
    await db.batchUpdate(updates);
    const store = await getStore(user.uid);
    refreshStore(store?.slug);
    return undefined;
  });
}

/** Crea una copia oculta de un producto (con sus fotos) al final de la lista. */
export async function duplicateProduct(id: string): Promise<ActionResult<{ id: string }>> {
  return run(async () => {
    const user = await requireUserForAction();
    const db = await getDb();
    const source = await db.get<Product>(`${productsPath(user.uid)}/${id}`);
    if (!source) throw new UserError("Ese producto ya no existe.");
    const base = await getLimits();
    const store = await getStore(user.uid);
    if (!store) throw new UserError("Primero crea tu tienda.");
    const max = limitsFor(base, store).products;
    if (activeProducts(store.counts) >= max) {
      throw new UserError(`Llegaste a ${max} productos, el máximo de tu plan. Borra uno o cambia de plan para duplicar.`);
    }
    const newId = db.newId();
    const stamp = Date.now().toString(36);
    const copies: ImageRef[] = [];
    for (const [i, img] of source.images.entries()) {
      const copy = await copyImage(user.uid, img, `${stamp}-${newId.slice(0, 6)}${i}.webp`);
      if (copy) copies.push(copy);
    }
    const suffix = " (copia)";
    const name = `${source.name.slice(0, 60 - suffix.length)}${suffix}`;
    const slug = await uniqueProductSlug(user.uid, name);
    const now = Date.now();
    try {
      await db.tx(async (tx) => {
        const s = await tx.get<Store>(storePath(user.uid));
        if (!s) throw new UserError("Primero crea tu tienda.");
        if (activeProducts(s.counts) >= limitsFor(base, s).products) throw new UserError(`Llegaste a ${limitsFor(base, s).products} productos, el máximo de tu plan.`);
        tx.set(`${productsPath(user.uid)}/${newId}`, {
          name,
          slug,
          description: source.description,
          price: source.price,
          priceFrom: source.priceFrom,
          availability: source.availability,
          visible: false,
          categoryId: source.categoryId,
          images: copies,
          // La copia no duplica existencias: queda sin cuenta hasta que el vendedor la defina.
          options: normalizeOptions(source.options).map((o) => ({ ...o, values: o.values.map(({ stock: _stock, ...v }) => v) })),
          stock: null,
          order: now,
          createdAt: now,
          updatedAt: now,
        });
        tx.update(storePath(user.uid), { "counts.products": increment(1), updatedAt: now });
      });
    } catch (err) {
      await removeImages(copies.map((c) => c.path));
      throw err;
    }
    refreshStore(store.slug);
    return { id: newId };
  });
}

export type BulkOp =
  | { type: "availability"; value: Availability }
  | { type: "visible"; value: boolean }
  | { type: "category"; categoryId: string | null }
  | { type: "delete" };

const BULK_MAX = 100;

/** Una misma acción sobre varios productos a la vez. */
export async function bulkProducts(ids: string[], op: BulkOp): Promise<ActionResult<{ count: number }>> {
  return run(async () => {
    const user = await requireUserForAction();
    const unique = [...new Set(ids)].slice(0, BULK_MAX);
    if (unique.length === 0) throw new UserError("Elige al menos un producto.");
    const db = await getDb();
    const store = await getStore(user.uid);
    if (!store) throw new UserError("Primero crea tu tienda.");
    const existing = new Map((await db.list<Product>(productsPath(user.uid))).map((p) => [p.id, p]));
    const targets = unique.filter((id) => existing.has(id));
    if (targets.length === 0) throw new UserError("Esos productos ya no existen.");
    const now = Date.now();

    if (op.type === "delete") {
      const images = targets.flatMap((id) => existing.get(id)!.images.map((i) => i.path));
      await db.tx(async (tx) => {
        const s = await tx.get<Store>(storePath(user.uid));
        if (!s) return;
        for (const id of targets) tx.delete(`${productsPath(user.uid)}/${id}`);
        const lockedGone = targets.filter((id) => existing.get(id)!.planLocked).length;
        tx.update(storePath(user.uid), { "counts.products": increment(-targets.length), ...(lockedGone ? { "counts.locked": increment(-lockedGone) } : {}), updatedAt: now });
      });
      await removeImages(images);
    } else {
      let data: Record<string, unknown>;
      if (op.type === "availability") {
        if (!["available", "soldout", "onrequest"].includes(op.value)) throw new UserError("Opción no válida.");
        data = { availability: op.value };
      } else if (op.type === "visible") {
        if (op.value && targets.some((id) => existing.get(id)!.planLocked)) throw new UserError("Algunos productos están fuera de tu plan. Actívalos primero o mejora tu plan.");
        data = { visible: Boolean(op.value) };
      } else if (op.type === "category") {
        if (op.categoryId) {
          const cat = await db.get<{ planLocked?: boolean }>(`${categoriesPath(user.uid)}/${op.categoryId}`);
          if (!cat) throw new UserError("Esa categoría ya no existe.");
          if (cat.planLocked) throw new UserError("Esa categoría está fuera de tu plan.");
        }
        data = { categoryId: op.categoryId ?? null };
      } else {
        throw new UserError("Acción no válida.");
      }
      await db.batchUpdate(targets.map((id) => ({ path: `${productsPath(user.uid)}/${id}`, data: { ...data, updatedAt: now } })));
    }
    refreshStore(store.slug);
    return { count: targets.length };
  });
}


/**
 * Activa o desactiva un producto por el plan. Cuando el catálogo tiene más productos que los que cubre el plan,
 * el vendedor elige cuáles quedan activos: desactiva uno para poder activar otro. Fuera de ese caso no hay nada que desactivar.
 */
export async function setPlanLock(id: string, locked: boolean): Promise<ActionResult> {
  return run(async () => {
    const user = await requireUserForAction();
    const base = await getLimits();
    const db = await getDb();
    let slug = "";
    await db.tx(async (tx) => {
      const store = await tx.get<Store>(storePath(user.uid));
      const product = await tx.get<Product>(`${productsPath(user.uid)}/${id}`);
      if (!store) throw new UserError("Primero crea tu tienda.");
      if (!product) throw new UserError("Ese producto ya no existe.");
      slug = store.slug;
      const max = limitsFor(base, store).products;
      if (Boolean(product.planLocked) === locked) return;
      if (locked) {
        if ((store.counts?.locked ?? 0) <= 0) throw new UserError("Tu plan cubre todos tus productos. Si ya no quieres mostrar uno, ocúltalo.");
        tx.update(`${productsPath(user.uid)}/${id}`, { planLocked: true, updatedAt: Date.now() });
        tx.update(storePath(user.uid), { "counts.locked": increment(1), updatedAt: Date.now() });
      } else {
        if (activeProducts(store.counts) >= max) {
          throw new UserError(`Tu plan permite ${max} productos activos. Desactiva otro o mejora tu plan para activar este.`);
        }
        tx.update(`${productsPath(user.uid)}/${id}`, { planLocked: false, updatedAt: Date.now() });
        tx.update(storePath(user.uid), { "counts.locked": increment(-1), updatedAt: Date.now() });
      }
    });
    refreshStore(slug);
    return undefined;
  });
}

/** Red de seguridad: si el panel detecta más productos activos que el plan, pide ajustar. No hace nada si todo cabe. */
export async function syncPlanLimits(): Promise<ActionResult<{ locked: number }>> {
  return run(async () => {
    const user = await requireUserForAction();
    const result = await enforcePlanLimits(user.uid);
    return { locked: result.locked };
  });
}
