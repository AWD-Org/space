import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { backendReady } from "@/lib/db";
import { adminSignOut } from "@/lib/actions/admin-auth";
import { NotConfigured } from "@/components/app/not-configured";
import { AdminMain, AdminNav, NavPendingProvider, NavProgress } from "@/components/admin/nav-pending";
import { FormSubmitButton, RefreshDataButton } from "@/components/admin/header-actions";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireAdmin();
  if (!backendReady()) return <NotConfigured />;
  return (
    <NavPendingProvider>
      <NavProgress />
      <div className="min-h-dvh bg-cloud/40">
        <header className="border-b border-ink/10 bg-white">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 sm:px-6">
            <span className="font-display text-lg font-semibold text-ink">Admin de Space</span>
            <AdminNav />
            <div className="ml-auto flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
              <span className="mr-2 hidden sm:inline">{user.email}</span>
              <Link href="/app" className="inline-flex min-h-11 items-center px-3 font-medium text-blueInk hover:underline">Mi panel</Link>
              <RefreshDataButton />
              <form action={adminSignOut}>
                <FormSubmitButton loadingText="Saliendo…">Cerrar admin</FormSubmitButton>
              </form>
            </div>
          </div>
        </header>
        <AdminMain className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">{children}</AdminMain>
      </div>
    </NavPendingProvider>
  );
}
