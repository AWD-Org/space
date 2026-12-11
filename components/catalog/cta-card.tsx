import { ArrowRight, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

/** Enlace de captación hacia la landing. El origen viaja en la URL: la landing lo mide, el catálogo no carga nada de terceros. */
export function spaceLink(slug: string, medium: "tarjeta" | "footer") {
  return `/?ref=catalogo&utm_source=catalogo&utm_medium=${medium}&utm_content=${encodeURIComponent(slug)}`;
}

/**
 * Rangos de pantalla (breakpoints de Tailwind) con su visibilidad y la fila en que cae la tarjeta.
 * La tarjeta va después de dos filas completas, y el número de columnas del grid cambia con el ancho,
 * así que hay una copia por rango y solo una se muestra (las demás quedan fuera del árbol de accesibilidad y del foco).
 * Hecho solo con CSS para que no haya salto de diseño al cargar.
 */
const RANGES = (sidebar: boolean) => [
  { at: 4, show: "block sm:hidden" }, // 2 columnas
  { at: 6, show: "hidden sm:block lg:hidden" }, // 3 columnas
  { at: sidebar ? 6 : 8, show: "hidden lg:block xl:hidden" },
  { at: sidebar ? 8 : 10, show: "hidden xl:block 2xl:hidden" },
  { at: sidebar ? 10 : 12, show: "hidden 2xl:block" },
];

/** Copias de la tarjeta que caben antes del último producto, indexadas por la posición donde se insertan. */
export function ctaSlots(total: number, sidebar: boolean) {
  const slots = new Map<number, string[]>();
  for (const r of RANGES(sidebar)) {
    if (r.at >= total) continue; // nunca al final
    slots.set(r.at, [...(slots.get(r.at) ?? []), r.show]);
  }
  return slots;
}

export function CtaCard({ slug, show }: { slug: string; show: string }) {
  // El contenedor solo decide en qué rango de pantalla se ve; la tarjeta tiene su propio diseño dentro.
  return (
    <div className={cn("col-span-full", show)}>
      <aside
        aria-label="Crea tu propio catálogo con Space"
        className="min-h-[15rem] rounded-3xl bg-white p-6 shadow-[0_1px_0_rgba(30,31,36,0.04),0_8px_28px_-12px_rgba(30,31,36,0.18)] ring-1 ring-ink/5 sm:flex sm:min-h-0 sm:items-center sm:justify-between sm:gap-8 sm:p-8"
      >
        <div className="min-w-0 sm:max-w-xl">
          <p className="flex items-center justify-between gap-3 text-sm font-medium text-ink sm:justify-start">
            ¿Tienes un negocio?
            <Sparkles className="h-4 w-4 text-spaceBlue" aria-hidden />
          </p>
          <p className="mt-3 text-balance font-display text-2xl font-semibold leading-tight tracking-tight text-ink sm:text-3xl">
            Tu negocio también merece su propio catálogo.
          </p>
          <p className="mt-2 text-muted-foreground">Créalo fácilmente y comparte tus productos con tus clientes.</p>
        </div>
        <div className="mt-5 sm:mt-0 sm:w-72 sm:shrink-0">
          <a
            href={spaceLink(slug, "tarjeta")}
            target="_blank"
            rel="noopener"
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-blueInk px-5 text-base font-medium text-white hover:bg-blueInk/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blueInk"
          >
            Crear mi catálogo gratis
            <ArrowRight className="h-4 w-4" aria-hidden />
          </a>
          <p className="mt-2 text-center text-sm text-muted-foreground">Se abre en otra pestaña, sin interrumpir tu navegación.</p>
        </div>
      </aside>
    </div>
  );
}
