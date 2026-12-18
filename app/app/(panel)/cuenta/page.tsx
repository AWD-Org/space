import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { getStoreForView } from "@/lib/data/queries";
import { PageHeader } from "@/components/app/shell";
import { AccountPanel } from "@/components/app/account-panel";
import { PlanPanel } from "@/components/app/plan-panel";
import { BILLING_ENABLED } from "@/lib/env";
import { effectivePlan, pastDueDeadline, plansEnabled } from "@/lib/plan";
import { CustomPlanPanel } from "@/components/app/custom-plan-panel";

export const metadata: Metadata = { title: "Mi cuenta" };

export default async function AccountPage() {
  const user = await requireUser();
  const store = await getStoreForView(user.uid);
  return (
    <>
      <PageHeader title="Mi cuenta" description="Tu correo, tu nombre y tu contraseña." />
      {store?.customPlan === "galaxia" && (
        <div className="mb-4">
          <CustomPlanPanel
            active={effectivePlan(store) === "galaxia"}
            status={store.subscription?.status ?? null}
            renewsAt={store.subscription?.renewsAt ?? null}
            hasStripe={Boolean(store.subscription?.stripeCustomerId) && (effectivePlan(store) === "galaxia" || store.subscription?.status === "past_due")}
            pastDueUntil={store.subscription?.status === "past_due" ? pastDueDeadline(store.subscription) : null}
            amountPesos={797}
          />
        </div>
      )}
      {BILLING_ENABLED && store && !store.customPlan && plansEnabled(store) && (
        <div className="mb-4">
          <PlanPanel
            plan={effectivePlan(store)}
            status={store.subscription?.status ?? null}
            renewsAt={store.subscription?.renewsAt ?? null}
            cancelAtPeriodEnd={Boolean(store.subscription?.cancelAtPeriodEnd)}
            hasStripe={Boolean(store.subscription?.stripeCustomerId)}
            courtesy={Boolean(store.subscription?.courtesy)}
            pastDueUntil={store.subscription?.status === "past_due" ? pastDueDeadline(store.subscription) : null}
            billing={store.subscription?.billing ?? null}
          />
        </div>
      )}
      <AccountPanel name={user.name} email={user.email} emailVerified={user.emailVerified !== false} pausedUntil={store?.pausedUntil ?? null} />
    </>
  );
}
