import { effectivePlan, upgradeFor } from "@/lib/plan";
import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { getLimits, getStoreForView, listCategories, listProducts } from "@/lib/data/queries";
import { limitsFor } from "@/lib/plan";
import { ProductsManager } from "@/components/app/products-manager";

export const metadata: Metadata = { title: "Productos" };

export default async function ProductsPage() {
  const user = await requireUser();
  const [products, categories, base, store] = await Promise.all([listProducts(user.uid), listCategories(user.uid), getLimits(), getStoreForView(user.uid)]);
  const limits = limitsFor(base, store ?? {});
  return (
    <>
      <ProductsManager products={products} categories={categories} limit={limits.products} categoryLimit={limits.categories} upgrade={upgradeFor(effectivePlan(store ?? {}))} />
    </>
  );
}
