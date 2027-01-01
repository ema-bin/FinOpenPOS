"use client";

import { useEffect, useState } from "react";
import { SHOW_INSTALL_EVENT } from "@/lib/pwa/install";
import { readPushCapabilities, type PushCapabilitySnapshot } from "@/lib/push/capabilities";
import {
  activatePushFromUserGesture,
  backendHasSubscription,
  disableCurrentDevicePush,
  getLocalPushSubscription,
  prefetchPushResources,
  reconcilePushSubscription,
} from "@/lib/push/browser";

type UiState =
  | "loading"
  | "activated"
  | "disabled"
  | "pending"
  | "blocked"
  | "install"
  | "unsupported"
  | "sync-error";

export function PushSettings() {
  const [capabilities, setCapabilities] = useState<PushCapabilitySnapshot | null>(null);
  const [state, setState] = useState<UiState>("loading");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [help, setHelp] = useState(false);

  const refresh = async () => {
    const next = readPushCapabilities();
    setCapabilities(next);
    if (next.iosNeedsInstall) {
      setState("install");
      return;
    }
    if (!next.compatible) {
      setState("unsupported");
      return;
    }
    if (next.permission === "denied") {
      setState("blocked");
      return;
    }
    if (next.permission === "default") {
      setState("pending");
      return;
    }
    try {
      await reconcilePushSubscription();
      const local = await getLocalPushSubscription();
      if (!local) {
        setState("disabled");
        return;
      }
      const registered = await backendHasSubscription(local.endpoint);
      setState(registered ? "activated" : "sync-error");
    } catch {
      setState("sync-error");
    }
  };

  useEffect(() => {
    refresh().catch(() => setState("sync-error"));
  }, []);

  const activate = async () => {
    setBusy(true);
    setMessage("");
    try {
      const prefetched = await prefetchPushResources();
      await activatePushFromUserGesture(prefetched);
      setMessage("Listo. Este dispositivo ya puede recibir notificaciones.");
      await refresh();
    } catch (error) {
      if (error instanceof Error && error.name === "PushPermissionDenied") {
        setState("blocked");
        setMessage("El permiso quedó bloqueado. Podés habilitarlo desde la configuración del dispositivo.");
      } else {
        setMessage(error instanceof Error ? error.message : "No pudimos activar las notificaciones.");
      }
    } finally {
      setBusy(false);
    }
  };

  const disable = async () => {
    setBusy(true);
    setMessage("");
    try {
      await disableCurrentDevicePush();
      setMessage("Desactivamos las notificaciones en este dispositivo.");
      await refresh();
    } catch {
      setMessage("No pudimos desactivar las notificaciones.");
    } finally {
      setBusy(false);
    }
  };

  const sendTest = async () => {
    setBusy(true);
    setMessage("");
    try {
      const local = await getLocalPushSubscription();
      if (!local) throw new Error("Este dispositivo no tiene una suscripción activa.");
      const response = await fetch("/api/player/push/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint: local.endpoint }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || "No pudimos enviar la prueba.");
      setMessage(body.message || "El servicio aceptó el envío. Si no ves la notificación, revisá el dispositivo.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "No pudimos enviar la prueba.");
    } finally {
      setBusy(false);
    }
  };

  const copy: Record<UiState, { title: string; detail: string }> = {
    loading: { title: "Notificaciones", detail: "Revisando este dispositivo..." },
    activated: { title: "Notificaciones activadas", detail: "Este dispositivo puede recibir avisos de PadelCentral." },
    disabled: { title: "Notificaciones desactivadas", detail: "Podés activarlas cuando quieras en este dispositivo." },
    pending: { title: "Permiso pendiente", detail: "Todavía no autorizaste las notificaciones en este dispositivo." },
    blocked: {
      title: "Permiso bloqueado",
      detail: "El sistema o el navegador bloqueó las notificaciones. Hay que habilitarlas desde la configuración.",
    },
    install: {
      title: "Instalación requerida",
      detail: "En iPhone, PadelCentral tiene que estar en la pantalla de inicio para recibir notificaciones.",
    },
    unsupported: { title: "Dispositivo no compatible", detail: "Este navegador no puede recibir notificaciones de PadelCentral." },
    "sync-error": {
      title: "Error de sincronización",
      detail: "El permiso está concedido, pero no pudimos asociar este dispositivo. Probá de nuevo.",
    },
  };

  const current = copy[state];

  return (
    <section className="space-y-3 rounded-3xl border border-white/10 bg-[#111827] p-4">
      <h2 className="text-lg font-semibold">Notificaciones</h2>
      <p className="font-medium">{current.title}</p>
      <p className="text-sm text-slate-300">{current.detail}</p>

      <div className="flex flex-wrap gap-2">
        {state === "activated" ? (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={sendTest}
              className="min-h-11 rounded-xl bg-lime-400 px-4 text-sm font-semibold text-slate-950 disabled:opacity-60"
            >
              Enviar prueba
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={disable}
              className="min-h-11 rounded-xl border border-white/10 px-4 text-sm text-slate-200 disabled:opacity-60"
            >
              Desactivar
            </button>
          </>
        ) : null}
        {state === "disabled" || state === "pending" || state === "sync-error" ? (
          <button
            type="button"
            disabled={busy}
            onClick={activate}
            className="min-h-11 rounded-xl bg-lime-400 px-4 text-sm font-semibold text-slate-950 disabled:opacity-60"
          >
            {state === "sync-error" ? "Reintentar" : "Activar notificaciones"}
          </button>
        ) : null}
        {state === "install" ? (
          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event(SHOW_INSTALL_EVENT))}
            className="min-h-11 rounded-xl bg-lime-400 px-4 text-sm font-semibold text-slate-950"
          >
            Cómo instalar
          </button>
        ) : null}
        {state === "blocked" || state === "install" || state === "unsupported" ? (
          <button
            type="button"
            onClick={() => setHelp((value) => !value)}
            className="min-h-11 rounded-xl border border-white/10 px-4 text-sm text-slate-200"
          >
            Ver instrucciones
          </button>
        ) : null}
      </div>

      {help ? (
        <div className="rounded-xl border border-white/10 bg-white/5 p-3 text-sm text-slate-300">
          {capabilities?.platform === "ios" ? (
            <p>En iPhone: Configuración → Notificaciones → PadelCentral, y permití los avisos. La app tiene que estar agregada a la pantalla de inicio.</p>
          ) : capabilities?.platform === "android" ? (
            <p>En Android: abrí la información del sitio o de la app, entrá a Notificaciones y permitilas.</p>
          ) : (
            <p>En el navegador, abrí el candado o el ícono de información junto a la dirección y permití las notificaciones.</p>
          )}
        </div>
      ) : null}

      {message ? <p className="text-sm text-slate-300">{message}</p> : null}
    </section>
  );
}
