"use client";

import * as React from "react";

const KEY = process.env.NEXT_PUBLIC_POSTHOG_KEY;
const HOST = process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com";

/**
 * Analítica de la landing y del registro. Se monta SOLO en esas páginas, nunca en los catálogos
 * (sus visitantes son clientes de cada vendedor). Sin cookies ni almacenamiento: el estado vive en memoria.
 * Sin la variable NEXT_PUBLIC_POSTHOG_KEY no hace nada. Los UTM de la URL se guardan como propiedades del evento.
 */
export function Analytics({ event }: { event?: string }) {
  React.useEffect(() => {
    if (!KEY) return;
    let cancelled = false;
    void import("posthog-js").then(({ default: posthog }) => {
      if (cancelled) return;
      if (!posthog.__loaded) {
        posthog.init(KEY, {
          api_host: HOST,
          persistence: "memory",
          autocapture: false,
          disable_session_recording: true,
          disable_surveys: true,
          person_profiles: "identified_only",
          respect_dnt: true,
          capture_pageview: false,
        });
      }
      posthog.capture("$pageview");
      if (event) posthog.capture(event);
    });
    return () => {
      cancelled = true;
    };
  }, [event]);
  return null;
}
