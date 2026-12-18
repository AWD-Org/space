"use client";

import * as React from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import { refreshAdminData } from "@/lib/actions/admin";
import { toast } from "@/lib/toast";

/** Vuelve a leer los datos del panel y lo avisa al terminar. */
export function RefreshDataButton() {
  const [pending, start] = React.useTransition();
  function refresh() {
    start(async () => {
      try {
        await refreshAdminData();
        toast.success("Datos actualizados.");
      } catch {
        toast.error("No pudimos actualizar los datos. Intenta de nuevo.");
      }
    });
  }
  return (
    <Button type="button" variant="ghost" size="sm" className="text-blueInk" onClick={refresh} loading={pending} loadingText="Actualizando…" title="Los datos del panel se guardan hasta 5 minutos">
      Actualizar datos
    </Button>
  );
}

/** Botón de un formulario con acción del servidor: spinner mientras se envía. */
export function FormSubmitButton({ children, loadingText }: { children: React.ReactNode; loadingText: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="ghost" size="sm" className="text-blueInk" loading={pending} loadingText={loadingText}>
      {children}
    </Button>
  );
}
