"use client";

import * as React from "react";
import Link from "next/link";
import { Lock } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Control bloqueado por el plan: no se puede activar, y al pasar el cursor, enfocarlo con el teclado o tocarlo
 * muestra un aviso con la mejora que lo desbloquea y un enlace a los planes.
 */
export function LockedHint({
  children,
  message,
  showPlansLink = true,
  align = "start",
  className,
}: {
  children: React.ReactNode;
  message: string;
  showPlansLink?: boolean;
  align?: "start" | "end";
  className?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const id = React.useId();
  const root = React.useRef<HTMLSpanElement>(null);
  React.useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <span ref={root} className="relative inline-flex" onPointerEnter={(e) => e.pointerType === "mouse" && setOpen(true)} onPointerLeave={(e) => e.pointerType === "mouse" && setOpen(false)}>
      <button
        type="button"
        aria-disabled="true"
        aria-describedby={open ? id : undefined}
        onClick={() => setOpen(true)}
        onFocus={() => setOpen(true)}
        className={cn("inline-flex min-h-11 cursor-not-allowed whitespace-nowrap items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium text-muted-foreground/80 outline-none focus-visible:ring-2 focus-visible:ring-spaceBlue/50", className)}
      >
        <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden />
        {children}
      </button>
      {open && (
        <span
          id={id}
          role="tooltip"
          className={cn(
            "absolute top-full z-40 mt-1.5 w-[min(15rem,calc(100vw-2rem))] rounded-xl bg-ink px-3.5 py-2.5 text-left text-[0.8125rem] font-normal leading-snug text-white shadow-lg",
            align === "end" ? "right-0" : "left-0",
          )}
        >
          {message}
          {showPlansLink && (
            <Link href="/app/cuenta" className="mt-1.5 block font-medium text-[#B7C2FF] underline-offset-2 hover:underline">
              Ver planes
            </Link>
          )}
        </span>
      )}
    </span>
  );
}
