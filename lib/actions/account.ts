"use server";

import { getDb } from "@/lib/db";
import { requireUserForAction } from "@/lib/auth/session";
import { getStore, storePath } from "@/lib/data/queries";
import type { ActionResult } from "@/lib/types";
import { PAUSE_OPTIONS } from "@/lib/account-options";
import { refreshStore, run, UserError } from "./helpers";


/** Pausa la tienda unos días: el catálogo sigue en línea pero sin tomar pedidos, y se reactiva sola. */
export async function pauseStore(days: number): Promise<ActionResult<{ until: number }>> {
  return run(async () => {
    const user = await requireUserForAction();
    if (!PAUSE_OPTIONS.includes(days as (typeof PAUSE_OPTIONS)[number])) throw new UserError("Elige 30, 60 o 90 días.");
    const store = await getStore(user.uid);
    if (!store) throw new UserError("Primero crea tu tienda.");
    const until = Date.now() + days * 86_400_000;
    const db = await getDb();
    await db.update(storePath(user.uid), { pausedUntil: until, updatedAt: Date.now() });
    refreshStore(store.slug);
    return { until };
  });
}

export async function resumeStore(): Promise<ActionResult> {
  return run(async () => {
    const user = await requireUserForAction();
    const store = await getStore(user.uid);
    if (!store) throw new UserError("Primero crea tu tienda.");
    const db = await getDb();
    await db.update(storePath(user.uid), { pausedUntil: null, updatedAt: Date.now() });
    refreshStore(store.slug);
    return undefined;
  });
}
