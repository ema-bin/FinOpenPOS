"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

type CastConnection = {
  id: string;
  state: string;
  terminate: () => void;
  addEventListener: (type: "close" | "terminate", listener: () => void) => void;
};
type CastRequestCtor = new (url: string) => {
  start: () => Promise<CastConnection>;
  reconnect: (id: string) => Promise<CastConnection>;
};

function castCtor(): CastRequestCtor | null {
  return (window as Window & { PresentationRequest?: CastRequestCtor }).PresentationRequest ?? null;
}

function castIsLive(connection: CastConnection) {
  return connection.state === "connecting" || connection.state === "connected";
}

function watchCast(storageKey: string, connection: CastConnection, onEnd: () => void) {
  const end = () => {
    sessionStorage.removeItem(storageKey);
    onEnd();
  };
  connection.addEventListener("close", end);
  connection.addEventListener("terminate", end);
}

export function CastScreenButton({ storageKey, path }: { storageKey: string; path: string }) {
  const [connection, setConnection] = useState<CastConnection | null>(null);
  const [busy, setBusy] = useState(false);
  const live = connection != null && castIsLive(connection);

  useEffect(() => {
    const ctor = castCtor();
    const raw = sessionStorage.getItem(storageKey);
    if (!ctor || !raw) return;
    let stored: { id?: string; url?: string };
    try {
      stored = JSON.parse(raw) as { id?: string; url?: string };
    } catch {
      sessionStorage.removeItem(storageKey);
      return;
    }
    if (!stored.id || !stored.url) return;
    let cancelled = false;
    void new ctor(stored.url).reconnect(stored.id).then((next) => {
      if (cancelled) return;
      if (!castIsLive(next)) {
        sessionStorage.removeItem(storageKey);
        return;
      }
      watchCast(storageKey, next, () => setConnection(null));
      setConnection(next);
    }).catch(() => {
      if (!cancelled) sessionStorage.removeItem(storageKey);
    });
    return () => {
      cancelled = true;
    };
  }, [storageKey]);

  function send() {
    const ctor = castCtor();
    if (!ctor) {
      toast.error("Este navegador no busca teles. Abrí el torneo con Chrome, en la misma red.");
      return;
    }
    const host = window.location.hostname;
    if (host === "localhost" || host === "127.0.0.1" || host === "[::1]") {
      toast.error("La tele no puede abrir localhost. Entrá a la app con la IP de esta PC en la red.");
      return;
    }
    const url = `${window.location.origin}${path}`;
    setBusy(true);
    void new ctor(url).start().then((next) => {
      sessionStorage.setItem(storageKey, JSON.stringify({ id: next.id, url }));
      watchCast(storageKey, next, () => setConnection(null));
      setConnection(next);
      toast.success("Se abrió el tablero en la tele");
    }).catch((error: unknown) => {
      const name = error instanceof DOMException ? error.name : "";
      if (name === "AbortError" || name === "NotAllowedError") return;
      if (name === "NotFoundError") {
        toast.error("No hay teles con Cast en esta red.");
        return;
      }
      toast.error("No se pudo enviar a la tele");
    }).finally(() => setBusy(false));
  }

  function stop() {
    if (!connection) return;
    setBusy(true);
    try {
      connection.terminate();
      sessionStorage.removeItem(storageKey);
      setConnection(null);
      toast.success("Se cortó el envío del tablero");
    } catch {
      toast.error("No se pudo cortar el envío");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button type="button" variant="outline" disabled={busy} onClick={() => (live ? stop() : send())}>
      {live ? "Parar el cast" : "Enviar a una tele"}
    </Button>
  );
}
