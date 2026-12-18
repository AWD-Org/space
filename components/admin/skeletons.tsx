import { Skeleton, SkeletonHeader, SkeletonPage, SkeletonPanel } from "@/components/ui/skeleton";

/** Esqueleto del Resumen: cuatro cifras y dos paneles. */
export function AdminSummarySkeleton() {
  return (
    <SkeletonPage>
      <SkeletonHeader />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <SkeletonPanel key={i} className="space-y-3 !p-4 sm:!p-4">
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-9 w-20" />
            <Skeleton className="h-3 w-32 max-w-full" />
          </SkeletonPanel>
        ))}
      </div>
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <SkeletonPanel className="space-y-4">
          <Skeleton className="h-5 w-36" />
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {Array.from({ length: 5 }, (_, i) => (
              <Skeleton key={i} className="h-16 rounded-xl" />
            ))}
          </div>
        </SkeletonPanel>
        <SkeletonPanel className="space-y-4">
          <Skeleton className="h-5 w-52" />
          <Skeleton className="h-24 w-full" />
        </SkeletonPanel>
      </div>
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        {Array.from({ length: 2 }, (_, i) => (
          <SkeletonPanel key={i} className="space-y-4">
            <Skeleton className="h-5 w-40" />
            {Array.from({ length: 4 }, (_, j) => (
              <div key={j} className="flex items-center justify-between gap-4">
                <Skeleton className="h-4 w-48 max-w-[65%]" />
                <Skeleton className="h-4 w-16" />
              </div>
            ))}
          </SkeletonPanel>
        ))}
      </div>
    </SkeletonPage>
  );
}

/** Esqueleto de una lista con encabezado (Uso justo y Actividad). */
export function AdminListSkeleton({ rows = 8 }: { rows?: number }) {
  return (
    <SkeletonPage>
      <SkeletonHeader />
      <SkeletonPanel>
        <div className="divide-y divide-ink/5">
          {Array.from({ length: rows }, (_, i) => (
            <div key={i} className="flex items-center justify-between gap-4 py-3.5">
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-4 w-56 max-w-full" />
                <Skeleton className="h-3 w-72 max-w-full" />
              </div>
              <Skeleton className="h-6 w-24 rounded-full" />
            </div>
          ))}
        </div>
      </SkeletonPanel>
    </SkeletonPage>
  );
}

/** Esqueleto de Usuarios: buscador, filtros y cuentas con su botón «Administrar». */
export function AdminUsersSkeleton() {
  return (
    <SkeletonPage>
      <SkeletonHeader />
      <div className="mb-4 flex gap-2">
        <Skeleton className="h-11 flex-1 rounded-full" />
        <Skeleton className="h-11 w-24 rounded-full" />
      </div>
      <div className="mb-4 flex flex-wrap gap-1">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="h-11 w-20 rounded-full" />
        ))}
      </div>
      <SkeletonPanel>
        <div className="divide-y divide-ink/5">
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="flex items-start justify-between gap-3 py-4">
              <div className="min-w-0 flex-1 space-y-2.5">
                <div className="flex flex-wrap gap-2">
                  <Skeleton className="h-5 w-36" />
                  <Skeleton className="h-5 w-16 rounded-full" />
                  <Skeleton className="h-5 w-20 rounded-full" />
                </div>
                <Skeleton className="h-4 w-64 max-w-full" />
                <Skeleton className="h-3.5 w-96 max-w-full" />
              </div>
              <Skeleton className="h-9 w-28 rounded-full" />
            </div>
          ))}
        </div>
      </SkeletonPanel>
    </SkeletonPage>
  );
}
