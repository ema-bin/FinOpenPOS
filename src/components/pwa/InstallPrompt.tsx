"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { CheckIcon, PlusSquareIcon } from "lucide-react";
import {
  BOOKING_CONFIRMED_EVENT,
  INSTALL_DISMISSED_KEY,
  SHOW_INSTALL_EVENT,
  detectPlatform,
  installDismissedRecently,
  installHint,
  isEmbeddedBrowser,
  isStandaloneDisplay,
  type InstallPlatform,
} from "@/lib/pwa/install";

type DeferredInstallPrompt = {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

type InstallInfo = {
  standalone: boolean;
  platform: InstallPlatform;
  embedded: boolean;
};

function IosShareIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M12 3v12" />
      <path d="m7 8 5-5 5 5" />
      <path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />
    </svg>
  );
}

/**
 * Invitación a instalar PadelCentral como app.
 * - Android/Chrome: usa beforeinstallprompt tras una interacción significativa
 *   (ingreso con cuenta o reserva completada).
 * - iOS y navegadores sin ese mecanismo: instrucciones manuales.
 * - Nunca aparece en modo standalone ni tapa los flujos de ingreso.
 * - El menú de la cuenta puede forzarla en cualquier momento.
 */
export function InstallPrompt() {
  const pathname = usePathname();
  const [info, setInfo] = useState<InstallInfo | null>(null);
  const [deferred, setDeferred] = useState<DeferredInstallPrompt | null>(null);
  const [authenticated, setAuthenticated] = useState(false);
  const [booked, setBooked] = useState(false);
  const [open, setOpen] = useState(false);
  const [forced, setForced] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    const nav = navigator as Navigator & { standalone?: boolean };
    setInfo({
      standalone: isStandaloneDisplay(
        window.matchMedia("(display-mode: standalone)").matches,
        nav.standalone
      ),
      platform: detectPlatform(navigator.userAgent, navigator.maxTouchPoints ?? 0),
      embedded: isEmbeddedBrowser(navigator.userAgent),
    });

    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setDeferred(event as unknown as DeferredInstallPrompt);
    };
    const onInstalled = () => {
      setOpen(false);
      setDeferred(null);
      try {
        window.localStorage.setItem(INSTALL_DISMISSED_KEY, String(Date.now()));
      } catch {
        // Sin almacenamiento el cartel simplemente puede volver a aparecer.
      }
    };
    const onBooked = () => setBooked(true);
    const onForce = () => {
      setForced(true);
      setOpen(true);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    window.addEventListener(BOOKING_CONFIRMED_EVENT, onBooked);
    window.addEventListener(SHOW_INSTALL_EVENT, onForce);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
      window.removeEventListener(BOOKING_CONFIRMED_EVENT, onBooked);
      window.removeEventListener(SHOW_INSTALL_EVENT, onForce);
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/player/session", { cache: "no-store" })
      .then((res) => res.json())
      .then((body) => {
        if (!cancelled) setAuthenticated(Boolean(body?.authenticated));
      })
      .catch(() => {
        if (!cancelled) setAuthenticated(false);
      });
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  const inAuthFlow = pathname?.startsWith("/ingresar") || pathname?.startsWith("/auth") || false;

  useEffect(() => {
    if (!info || info.standalone || open || inAuthFlow) return;
    if (!authenticated && !booked) return;
    let stored: string | null = null;
    try {
      stored = window.localStorage.getItem(INSTALL_DISMISSED_KEY);
    } catch {
      stored = null;
    }
    if (installDismissedRecently(stored, Date.now())) return;
    timerRef.current = window.setTimeout(() => setOpen(true), 1200);
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, [info, open, authenticated, booked, inAuthFlow]);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent("pcp:install-prompt", { detail: { open: Boolean(info && !info.standalone && open) } }));
  }, [info, open]);

  if (!info || info.standalone || !open) return null;

  const dismiss = () => {
    setOpen(false);
    setForced(false);
    try {
      window.localStorage.setItem(INSTALL_DISMISSED_KEY, String(Date.now()));
    } catch {
      // Sin almacenamiento el descarte no persiste, pero el cartel se cierra.
    }
  };

  const install = async () => {
    if (!deferred) return;
    try {
      await deferred.prompt();
      const choice = await deferred.userChoice;
      setDeferred(null);
      if (choice.outcome === "accepted") {
        setOpen(false);
        setForced(false);
      } else {
        dismiss();
      }
    } catch {
      setDeferred(null);
    }
  };

  const hints = installHint(info.platform, info.embedded);
  const isIosSafari = info.platform === "ios" && !info.embedded && !deferred;

  return (
    <div
      role="dialog"
      aria-label="Instalar PadelCentral"
      className="fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-50 mx-auto w-auto max-w-md rounded-2xl border border-white/10 bg-[#111827] p-4 text-slate-50 shadow-2xl"
    >
      <div className="flex items-start gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/meta/icon-192.png" alt="" className="h-12 w-12 shrink-0 rounded-xl" />
        <div className="min-w-0">
          <p className="font-semibold">Instalá PadelCentral</p>
          <p className="mt-0.5 text-sm leading-snug text-slate-300">
            Tu club, siempre a mano. Reservá turnos y seguí tus torneos desde tu celular.
          </p>
        </div>
      </div>

      {isIosSafari ? (
        <ol className="mt-3 space-y-2 rounded-xl border border-white/10 bg-white/5 p-3 text-sm text-slate-200">
          <li className="flex items-center gap-2.5">
            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-sky-500/20 text-sky-300">
              <IosShareIcon className="h-4 w-4" />
            </span>
            <span>
              Tocá <strong className="text-white">Compartir</strong> en la barra de abajo de Safari.
            </span>
          </li>
          <li className="flex items-center gap-2.5">
            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/10 text-slate-100">
              <PlusSquareIcon className="h-4 w-4" />
            </span>
            <span>
              Elegí <strong className="text-white">Agregar a pantalla de inicio</strong>.
            </span>
          </li>
          <li className="flex items-center gap-2.5">
            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-lime-400/20 text-lime-300">
              <CheckIcon className="h-4 w-4" />
            </span>
            <span>
              Tocá <strong className="text-white">Agregar</strong> arriba a la derecha.
            </span>
          </li>
        </ol>
      ) : !deferred ? (
        <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm leading-relaxed text-slate-300">
          {hints.map((hint) => (
            <li key={hint}>{hint}</li>
          ))}
        </ol>
      ) : null}

      <div className="mt-4 flex gap-2">
        {deferred ? (
          <button
            type="button"
            onClick={install}
            className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl bg-lime-400 px-4 text-sm font-semibold text-slate-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-400"
          >
            Instalar aplicación
          </button>
        ) : null}
        <button
          type="button"
          onClick={dismiss}
          className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl px-4 text-sm font-medium text-slate-300 hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-400"
        >
          Ahora no
        </button>
      </div>
      {forced ? (
        <p className="mt-2 text-center text-xs text-slate-400">
          Si ya la instalaste, abrila desde el ícono de tu pantalla de inicio.
        </p>
      ) : null}
    </div>
  );
}
