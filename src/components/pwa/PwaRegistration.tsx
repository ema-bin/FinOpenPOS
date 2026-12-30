"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Registra el service worker (solo se monta en rutas de jugador) y avisa
 * cuando hay una versión nueva esperando. La actualización nunca es
 * automática: la confirma la persona con "Actualizar".
 */
export function PwaRegistration() {
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const reloadingRef = useRef(false);
  const [updateReady, setUpdateReady] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    // Interruptor de emergencia: con NEXT_PUBLIC_PWA_ENABLED=false se
    // desregistra todo lo instalado y la web sigue funcionando sin SW.
    if (process.env.NEXT_PUBLIC_PWA_ENABLED === "false") {
      navigator.serviceWorker
        .getRegistrations()
        .then((registrations) => Promise.all(registrations.map((r) => r.unregister())))
        .catch(() => undefined);
      return;
    }

    let cancelled = false;
    const hadController = Boolean(navigator.serviceWorker.controller);

    const onControllerChange = () => {
      if (reloadingRef.current) window.location.reload();
    };
    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);

    const checkForUpdate = () => {
      registrationRef.current?.update().catch(() => undefined);
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") checkForUpdate();
    };
    document.addEventListener("visibilitychange", onVisibility);

    navigator.serviceWorker
      .register("/sw.js", { scope: "/" })
      .then((registration) => {
        if (cancelled) return;
        registrationRef.current = registration;
        if (registration.waiting && hadController) setUpdateReady(true);

        registration.addEventListener("updatefound", () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener("statechange", () => {
            if (installing.state === "installed" && navigator.serviceWorker.controller) {
              setUpdateReady(true);
              setDismissed(false);
            }
          });
        });
      })
      .catch(() => {
        // Sin service worker la app sigue funcionando como web común.
      });

    return () => {
      cancelled = true;
      navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  if (!updateReady || dismissed) return null;

  const applyUpdate = () => {
    reloadingRef.current = true;
    const waiting = registrationRef.current?.waiting;
    if (waiting) {
      waiting.postMessage({ type: "SKIP_WAITING" });
    } else {
      window.location.reload();
    }
  };

  return (
    <div
      role="status"
      className="fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-50 mx-auto w-auto max-w-md rounded-2xl border border-white/10 bg-[#111827] p-4 text-slate-50 shadow-2xl"
    >
      <p className="text-sm font-medium">Hay una nueva versión de PadelCentral disponible.</p>
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={applyUpdate}
          className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl bg-lime-400 px-4 text-sm font-semibold text-slate-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-400"
        >
          Actualizar
        </button>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="inline-flex min-h-11 items-center justify-center rounded-xl px-4 text-sm font-medium text-slate-300 hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-400"
        >
          Ahora no
        </button>
      </div>
    </div>
  );
}
