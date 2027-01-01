"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { BellIcon } from "lucide-react";
import { readPushCapabilities } from "@/lib/push/capabilities";
import {
  PUSH_DISMISS_DAYS,
  PUSH_ONBOARDING_DELAY_MS,
  ensurePushDeviceId,
  pushDeniedKey,
  pushDismissKey,
  pushInviteDismissedRecently,
  shouldShowPushInvite,
  shouldSkipPushInvitePath,
} from "@/lib/push/onboarding";
import {
  activatePushFromUserGesture,
  getLocalPushSubscription,
  prefetchPushResources,
  reconcilePushSubscription,
} from "@/lib/push/browser";

const INSTALL_OPEN_EVENT = "pcp:install-prompt";

export function PushOnboarding() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [userId, setUserId] = useState<string | null>(null);
  const [installOpen, setInstallOpen] = useState(false);
  const resourcesRef = useRef<Awaited<ReturnType<typeof prefetchPushResources>>>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    const onInstall = (event: Event) => {
      const detail = (event as CustomEvent<{ open?: boolean }>).detail;
      setInstallOpen(Boolean(detail?.open));
    };
    window.addEventListener(INSTALL_OPEN_EVENT, onInstall);
    return () => window.removeEventListener(INSTALL_OPEN_EVENT, onInstall);
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/player/session", { cache: "no-store" })
      .then((res) => res.json())
      .then((body) => {
        if (!cancelled) setUserId(body?.authenticated && typeof body.userId === "string" ? body.userId : null);
      })
      .catch(() => {
        if (!cancelled) setUserId(null);
      });
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  useEffect(() => {
    if (!userId) {
      setOpen(false);
      return;
    }
    let cancelled = false;
    const run = async () => {
      const capabilities = readPushCapabilities();
      if (capabilities.permission === "granted") {
        await reconcilePushSubscription().catch(() => undefined);
      }
      const local = await getLocalPushSubscription();
      let fullyActivated = false;
      if (capabilities.permission === "granted" && local) {
        const status = await fetch("/api/player/push/status", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: local.endpoint }),
        })
          .then((res) => res.json())
          .catch(() => ({ registered: false }));
        fullyActivated = Boolean(status.registered);
      }
      if (cancelled) return;
      let deviceId = "device";
      let dismissed: string | null = null;
      let deniedRemembered = false;
      try {
        deviceId = ensurePushDeviceId(window.localStorage);
        dismissed = window.localStorage.getItem(pushDismissKey(userId, deviceId));
        deniedRemembered = window.localStorage.getItem(pushDeniedKey(userId, deviceId)) === "1";
      } catch {
        dismissed = null;
      }
      const days = Number(process.env.NEXT_PUBLIC_PUSH_DISMISS_DAYS ?? PUSH_DISMISS_DAYS);
      const updatePromptVisible = Boolean(document.querySelector('[role="status"]'));
      const show = shouldShowPushInvite({
        authenticated: true,
        compatible: capabilities.compatible,
        permission: capabilities.permission,
        fullyActivated,
        deniedRemembered,
        dismissedRecently: pushInviteDismissedRecently(dismissed, Date.now(), Number.isFinite(days) ? days : PUSH_DISMISS_DAYS),
        installPromptVisible: installOpen || Boolean(document.querySelector('[aria-label="Instalar PadelCentral"]')),
        updatePromptVisible,
        skipPath: shouldSkipPushInvitePath(pathname),
        iosNeedsInstall: capabilities.iosNeedsInstall,
      });
      if (!show) {
        setOpen(false);
        return;
      }
      resourcesRef.current = await prefetchPushResources().catch(() => null);
      if (cancelled) return;
      timerRef.current = window.setTimeout(() => setOpen(true), PUSH_ONBOARDING_DELAY_MS);
    };
    run().catch(() => undefined);
    return () => {
      cancelled = true;
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, [userId, pathname, installOpen]);

  if (!open || !userId) return null;

  const persistDismiss = () => {
    try {
      const deviceId = ensurePushDeviceId(window.localStorage);
      window.localStorage.setItem(pushDismissKey(userId, deviceId), String(Date.now()));
    } catch {
      // Sin almacenamiento el cartel puede volver a aparecer.
    }
  };

  const dismiss = () => {
    persistDismiss();
    setOpen(false);
  };

  const activate = async () => {
    setBusy(true);
    setError("");
    try {
      await activatePushFromUserGesture(resourcesRef.current);
      setDone(true);
    } catch (err) {
      if (err instanceof Error && err.name === "PushPermissionDenied") {
        try {
          const deviceId = ensurePushDeviceId(window.localStorage);
          window.localStorage.setItem(pushDeniedKey(userId, deviceId), "1");
        } catch {
          // El perfil igual puede mostrar el estado bloqueado.
        }
        setOpen(false);
        return;
      }
      setError(err instanceof Error ? err.message : "No pudimos activar las notificaciones.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-label="Activar notificaciones"
      className="fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-50 mx-auto w-auto max-w-md rounded-2xl border border-white/10 bg-[#111827] p-4 text-slate-50 shadow-2xl"
    >
      <div className="flex items-start gap-3">
        <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-lime-400/15 text-lime-300">
          <BellIcon className="h-6 w-6" />
        </span>
        <div className="min-w-0">
          <p className="font-semibold">{done ? "Notificaciones activadas" : "No te pierdas nada"}</p>
          <p className="mt-0.5 text-sm leading-snug text-slate-300">
            {done
              ? "Este dispositivo ya puede recibir avisos de PadelCentral."
              : "Activá las notificaciones y mantenete al día con tu actividad en PadelCentral."}
          </p>
        </div>
      </div>

      {!done ? (
        <ul className="mt-3 space-y-1.5 text-sm text-slate-200">
          <li>Confirmaciones y recordatorios de tus turnos.</li>
          <li>Horarios y resultados de tus torneos.</li>
          <li>Cambios de horario y disponibilidad.</li>
          <li>Novedades de tus complejos.</li>
        </ul>
      ) : null}

      {error ? <p className="mt-3 text-sm text-amber-300">{error}</p> : null}

      <div className="mt-4 flex gap-2">
        {done ? (
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl bg-lime-400 px-4 text-sm font-semibold text-slate-950"
          >
            Listo
          </button>
        ) : (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={activate}
              className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl bg-lime-400 px-4 text-sm font-semibold text-slate-950 disabled:opacity-60"
            >
              {busy ? "Activando..." : "Activar notificaciones"}
            </button>
            <button
              type="button"
              onClick={dismiss}
              className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl px-4 text-sm font-medium text-slate-300 hover:bg-white/10"
            >
              Ahora no
            </button>
          </>
        )}
      </div>
    </div>
  );
}
