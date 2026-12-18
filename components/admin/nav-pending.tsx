"use client";

import * as React from "react";
import Link, { useLinkStatus } from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/**
 * Avisa en todo el admin cuando una navegación o un filtro está en curso:
 * barra de progreso arriba, contenido atenuado y spinner en el enlace que se tocó.
 */
type Ctx = { report: (id: string, pending: boolean) => void; pending: boolean };
const NavPendingContext = React.createContext<Ctx>({ report: () => {}, pending: false });

export function NavPendingProvider({ children }: { children: React.ReactNode }) {
  const [ids, setIds] = React.useState<ReadonlySet<string>>(() => new Set());
  const report = React.useCallback((id: string, pending: boolean) => {
    setIds((prev) => {
      if (prev.has(id) === pending) return prev;
      const next = new Set(prev);
      if (pending) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);
  const pending = ids.size > 0;
  const value = React.useMemo(() => ({ report, pending }), [report, pending]);
  return <NavPendingContext.Provider value={value}>{children}</NavPendingContext.Provider>;
}

/** Registra un estado «en curso» en el contexto mientras `pending` sea verdadero. */
function useReportPending(pending: boolean) {
  const { report } = React.useContext(NavPendingContext);
  const id = React.useId();
  React.useEffect(() => {
    report(id, pending);
    return () => report(id, false);
  }, [id, pending, report]);
}

/** Barra fina fija arriba. Con «reducir movimiento» queda estática. */
export function NavProgress() {
  const { pending } = React.useContext(NavPendingContext);
  return (
    <>
      {pending && (
        <div className="admin-bar pointer-events-none fixed inset-x-0 top-0 z-[90] h-1 overflow-hidden bg-primary/15" aria-hidden>
          <span className="block h-full w-2/5 rounded-full bg-primary" />
        </div>
      )}
      <span className="sr-only" role="status" aria-live="polite">{pending ? "Cargando…" : ""}</span>
    </>
  );
}

/** Contenido principal: se atenúa un poco mientras llega lo nuevo. */
export function AdminMain({ children, className }: { children: React.ReactNode; className?: string }) {
  const { pending } = React.useContext(NavPendingContext);
  return (
    <main aria-busy={pending || undefined} className={cn(className, "transition-opacity duration-200", pending && "opacity-60 [transition-delay:150ms]")}>
      {children}
    </main>
  );
}

function LinkSpinner() {
  const { pending } = useLinkStatus();
  useReportPending(pending);
  return pending ? <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden /> : null;
}

/** Enlace del admin: conserva el prefetch de Next y muestra spinner mientras navega. */
export function AdminLink({ children, className, ...props }: React.ComponentProps<typeof Link>) {
  return (
    <Link className={cn("gap-2", className)} {...props}>
      {children}
      <LinkSpinner />
    </Link>
  );
}

const NAV = [
  { href: "/admin", label: "Resumen" },
  { href: "/admin/usuarios", label: "Usuarios" },
  { href: "/admin/uso", label: "Uso justo" },
  { href: "/admin/actividad", label: "Actividad" },
];

export function AdminNav() {
  const path = usePathname();
  return (
    <nav aria-label="Admin" className="flex flex-wrap gap-1">
      {NAV.map((n) => {
        const active = n.href === "/admin" ? path === "/admin" : path.startsWith(n.href);
        return (
          <AdminLink
            key={n.href}
            href={n.href}
            aria-current={active ? "page" : undefined}
            className={cn("inline-flex min-h-11 items-center rounded-full px-3.5 text-sm font-medium transition-colors", active ? "bg-spaceMist text-blueInk" : "text-ink hover:bg-cloud")}
          >
            {n.label}
          </AdminLink>
        );
      })}
    </nav>
  );
}

/** Buscador de usuarios: botón con spinner y la lista se atenúa mientras llegan los resultados. */
export function UsersSearch({ q, filter }: { q: string; filter: string }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  useReportPending(pending);
  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const needle = String(new FormData(e.currentTarget).get("q") ?? "").trim().slice(0, 80);
    const sp = new URLSearchParams();
    if (needle) sp.set("q", needle);
    if (filter !== "todas") sp.set("estado", filter);
    const qs = sp.toString();
    start(() => router.push(`/admin/usuarios${qs ? `?${qs}` : ""}`));
  }
  return (
    <form onSubmit={submit} role="search" className="mb-4 flex flex-wrap gap-2">
      <label className="sr-only" htmlFor="q">Buscar</label>
      <Input id="q" name="q" key={q} defaultValue={q} placeholder="Nombre, link, correo o WhatsApp" maxLength={80} className="h-11 min-w-0 flex-1 rounded-full px-4" />
      <Button type="submit" loading={pending} loadingText="Buscando…">Buscar</Button>
    </form>
  );
}
