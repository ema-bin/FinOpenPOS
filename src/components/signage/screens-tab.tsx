"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { promotionIsLive } from "@/lib/signage/resolve";
import { jsonInit, signageApi } from "@/components/signage/api";
import { SignagePlayer } from "@/components/signage/player";
import type { PlaybackSlide, SignagePlaylist, SignageScreen } from "@/components/signage/types";

const SOURCE: Record<SignageScreen["now"]["source"], string> = {
  override: "Reproducción manual",
  schedule: "Programación",
  default: "Lista de respaldo",
  fallback: "Ficha del club",
};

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

function castKey(screenId: number) {
  return `signage-cast:${screenId}`;
}

function castIsLive(connection: CastConnection) {
  return connection.state === "connecting" || connection.state === "connected";
}

function rememberCast(screenId: number, connection: CastConnection, url: string) {
  sessionStorage.setItem(castKey(screenId), JSON.stringify({ id: connection.id, url }));
}

function forgetCast(screenId: number) {
  sessionStorage.removeItem(castKey(screenId));
}

function watchCast(screenId: number, connection: CastConnection, onEnd: () => void) {
  const end = () => {
    forgetCast(screenId);
    onEnd();
  };
  connection.addEventListener("close", end);
  connection.addEventListener("terminate", end);
}

function CastButton({ screen }: { screen: SignageScreen }) {
  const [connection, setConnection] = useState<CastConnection | null>(null);
  const [busy, setBusy] = useState(false);
  const live = connection != null && castIsLive(connection);

  useEffect(() => {
    const ctor = castCtor();
    const raw = sessionStorage.getItem(castKey(screen.id));
    if (!ctor || !raw) return;
    let stored: { id?: string; url?: string };
    try {
      stored = JSON.parse(raw) as { id?: string; url?: string };
    } catch {
      forgetCast(screen.id);
      return;
    }
    if (!stored.id || !stored.url) return;
    let cancelled = false;
    void new ctor(stored.url).reconnect(stored.id).then((next) => {
      if (cancelled) return;
      if (!castIsLive(next)) {
        forgetCast(screen.id);
        return;
      }
      watchCast(screen.id, next, () => setConnection(null));
      setConnection(next);
    }).catch(() => {
      if (!cancelled) forgetCast(screen.id);
    });
    return () => {
      cancelled = true;
    };
  }, [screen.id]);

  function send() {
    const ctor = castCtor();
    if (!ctor) {
      toast.error("Este navegador no busca teles. Abrí la cartelería con Chrome, en la misma red.");
      return;
    }
    const host = window.location.hostname;
    if (host === "localhost" || host === "127.0.0.1" || host === "[::1]") {
      toast.error("La tele no puede abrir localhost. Entrá a la app con la IP de esta PC en la red.");
      return;
    }
    const url = `${window.location.origin}/tv/${encodeURIComponent(screen.playbackToken)}`;
    setBusy(true);
    void new ctor(url).start().then((next) => {
      rememberCast(screen.id, next, url);
      watchCast(screen.id, next, () => setConnection(null));
      setConnection(next);
      toast.success(`Se abrió ${screen.name} en la tele`);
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
      forgetCast(screen.id);
      setConnection(null);
      toast.success(`Se cortó el envío de ${screen.name}`);
    } catch {
      toast.error("No se pudo cortar el envío");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button type="button" size="sm" variant="outline" disabled={busy || (!live && !screen.isActive)} onClick={() => (live ? stop() : send())}>
      {live ? "Parar el cast" : "Enviar a una tele"}
    </Button>
  );
}

function ScreenSettings({
  screen,
  lists,
  canWrite,
  pending,
  onSave,
}: {
  screen: SignageScreen;
  lists: SignagePlaylist[];
  canWrite: boolean;
  pending: boolean;
  onSave: (body: Record<string, unknown> & { id: number }) => void;
}) {
  const [name, setName] = useState(screen.name);
  const [location, setLocation] = useState(screen.location);
  const [active, setActive] = useState(screen.isActive);
  const [playlistId, setPlaylistId] = useState(screen.defaultPlaylistId == null ? "" : String(screen.defaultPlaylistId));

  useEffect(() => {
    setName(screen.name);
    setLocation(screen.location);
    setActive(screen.isActive);
    setPlaylistId(screen.defaultPlaylistId == null ? "" : String(screen.defaultPlaylistId));
  }, [screen.name, screen.location, screen.isActive, screen.defaultPlaylistId]);

  return (
    <form
      className="grid gap-3 rounded-md border bg-muted/30 p-3 md:grid-cols-2"
      onSubmit={(event) => {
        event.preventDefault();
        onSave({
          id: screen.id,
          name,
          location,
          is_active: active,
          default_playlist_id: playlistId || null,
        });
      }}
    >
      <div className="grid gap-1">
        <Label htmlFor={`screen-name-${screen.id}`}>Nombre</Label>
        <Input id={`screen-name-${screen.id}`} value={name} disabled={!canWrite} onChange={(event) => setName(event.target.value)} />
      </div>
      <div className="grid gap-1">
        <Label htmlFor={`screen-location-${screen.id}`}>Lugar</Label>
        <Input id={`screen-location-${screen.id}`} value={location} disabled={!canWrite} onChange={(event) => setLocation(event.target.value)} />
      </div>
      <label className="grid gap-1 text-sm">
        Lista de respaldo
        <select className="h-9 rounded-md border bg-background px-2" value={playlistId} disabled={!canWrite} onChange={(event) => setPlaylistId(event.target.value)}>
          <option value="">Sin lista</option>
          {lists.map((list) => <option key={list.id} value={list.id}>{list.name}</option>)}
        </select>
      </label>
      <label className="flex items-center gap-2 text-sm">
        <Switch checked={active} disabled={!canWrite} onCheckedChange={setActive} />
        Activa
      </label>
      <Button type="submit" size="sm" className="w-fit" disabled={!canWrite || pending || !name.trim()}>Guardar pantalla</Button>
    </form>
  );
}

function fail(error: unknown) {
  toast.error(error instanceof Error ? error.message : "No se pudo guardar");
}

export function ScreensTab({ canWrite }: { canWrite: boolean }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [defaultPlaylistId, setDefaultPlaylistId] = useState("");
  const [active, setActive] = useState(true);
  const [manual, setManual] = useState<Record<number, { playlistId: string; minutes: string }>>({});
  const screens = useQuery({ queryKey: ["signage-screens"], queryFn: () => signageApi<SignageScreen[]>("/api/signage/screens") });
  const lists = useQuery({ queryKey: ["signage-playlists"], queryFn: () => signageApi<SignagePlaylist[]>("/api/signage/playlists") });

  const create = useMutation({
    mutationFn: () => signageApi("/api/signage/screens", jsonInit("POST", {
      name,
      location,
      is_active: active,
      default_playlist_id: defaultPlaylistId || null,
    })),
    onSuccess: async () => {
      toast.success("Pantalla creada");
      setName("");
      setLocation("");
      await queryClient.invalidateQueries({ queryKey: ["signage-screens"] });
    },
    onError: fail,
  });

  const patch = useMutation({
    mutationFn: (body: Record<string, unknown> & { id: number }) => signageApi(`/api/signage/screens/${body.id}`, jsonInit("PATCH", body)),
    onSuccess: async () => {
      toast.success("Pantalla actualizada");
      await queryClient.invalidateQueries({ queryKey: ["signage-screens"] });
    },
    onError: fail,
  });

  const forcePlay = useMutation({
    mutationFn: ({ id, playlistId, minutes }: { id: number; playlistId: string; minutes: string }) =>
      signageApi(`/api/signage/screens/${id}/override`, jsonInit("POST", { playlist_id: Number(playlistId), minutes: minutes === "" ? null : Number(minutes) })),
    onSuccess: async () => {
      toast.success("La pantalla está pasando esa lista");
      await queryClient.invalidateQueries({ queryKey: ["signage-screens"] });
    },
    onError: fail,
  });

  const stopManual = useMutation({
    mutationFn: (id: number) => signageApi(`/api/signage/screens/${id}/override`, { method: "DELETE" }),
    onSuccess: async () => {
      toast.success("Volvió a la programación");
      await queryClient.invalidateQueries({ queryKey: ["signage-screens"] });
    },
    onError: fail,
  });

  return (
    <div className="grid gap-6">
      <form className="grid gap-3 rounded-lg border p-4 md:grid-cols-2" onSubmit={(event) => { event.preventDefault(); create.mutate(); }}>
        <div className="grid gap-1.5">
          <Label htmlFor="screen-name">Nombre</Label>
          <Input id="screen-name" value={name} disabled={!canWrite} onChange={(event) => setName(event.target.value)} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="screen-location">Lugar</Label>
          <Input id="screen-location" value={location} disabled={!canWrite} placeholder="Cantina" onChange={(event) => setLocation(event.target.value)} />
        </div>
        <label className="grid gap-1.5 text-sm">
          Lista de respaldo
          <select className="h-9 rounded-md border bg-background px-2" value={defaultPlaylistId} disabled={!canWrite} onChange={(event) => setDefaultPlaylistId(event.target.value)}>
            <option value="">Sin lista</option>
            {(lists.data ?? []).map((list) => <option key={list.id} value={list.id}>{list.name}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm">
          <Switch checked={active} disabled={!canWrite} onCheckedChange={setActive} />
          Activa
        </label>
        <Button type="submit" disabled={!canWrite || create.isPending}>Crear pantalla</Button>
      </form>

      <div className="grid gap-4">
        {(screens.data ?? []).map((screen) => {
          const choice = manual[screen.id] ?? { playlistId: "", minutes: "" };
          const playlist = (lists.data ?? []).find((list) => list.id === screen.now.playlistId) ?? null;
          const slides: PlaybackSlide[] = (playlist?.items ?? []).flatMap((item) => {
            const promo = item.promotion;
            if (!promo || !promotionIsLive(promo, screen.today)) return [];
            return [{
              id: item.id,
              durationSeconds: item.durationSeconds,
              contentType: promo.contentType,
              title: promo.title,
              description: promo.description,
              imageUrl: promo.imageUrl,
              price: promo.price,
              highlight: promo.highlight,
            }];
          });
          return (
            <article key={screen.id} className="grid gap-3 rounded-lg border p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-medium">{screen.name}</p>
                  <p className="text-sm text-muted-foreground">{screen.location || "Sin lugar"} · {screen.isActive ? "Activa" : "Pausada"}</p>
                  <p className="text-sm">Ahora: {SOURCE[screen.now.source]}{screen.now.playlistName ? ` · ${screen.now.playlistName}` : ""}</p>
                  <p className="text-sm text-muted-foreground">
                    Último contacto: {screen.lastSeenAt ? new Date(screen.lastSeenAt).toLocaleString("es-AR") : "todavía no se conectó"}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <CastButton screen={screen} />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void navigator.clipboard.writeText(screen.playbackUrl).then(() => toast.success("Link copiado"))}
                  >
                    Copiar link
                  </Button>
                </div>
              </div>
              <p className="break-all text-sm">{screen.playbackUrl}</p>
              <ScreenSettings
                screen={screen}
                lists={lists.data ?? []}
                canWrite={canWrite}
                pending={patch.isPending}
                onSave={(body) => patch.mutate(body)}
              />
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" variant="outline" disabled={!canWrite} onClick={() => patch.mutate({ id: screen.id, rotate_token: true })}>
                  Nuevo link
                </Button>
                <Button type="button" size="sm" variant="outline" disabled={!canWrite || screen.now.source !== "override"} onClick={() => stopManual.mutate(screen.id)}>
                  Terminar manual
                </Button>
              </div>
              <div className="flex flex-wrap items-end gap-2">
                <label className="grid gap-1 text-sm">
                  Forzar lista
                  <select className="h-9 rounded-md border bg-background px-2" value={choice.playlistId} disabled={!canWrite} onChange={(event) => setManual({ ...manual, [screen.id]: { ...choice, playlistId: event.target.value } })}>
                    <option value="">Elegí una lista</option>
                    {(lists.data ?? []).map((list) => <option key={list.id} value={list.id}>{list.name}</option>)}
                  </select>
                </label>
                <label className="grid gap-1 text-sm">
                  Minutos
                  <Input className="w-28" inputMode="numeric" placeholder="Hasta cortar" value={choice.minutes} disabled={!canWrite} onChange={(event) => setManual({ ...manual, [screen.id]: { ...choice, minutes: event.target.value } })} />
                </label>
                <Button type="button" disabled={!canWrite || !choice.playlistId} onClick={() => forcePlay.mutate({ id: screen.id, playlistId: choice.playlistId, minutes: choice.minutes })}>
                  Reproducir ahora
                </Button>
              </div>
              <div className="max-w-xl">
                <SignagePlayer mode="preview" items={slides} transition={playlist?.transition === "cut" ? "cut" : "fade"} fallback={{ name: screen.name, logoUrl: null }} />
              </div>
            </article>
          );
        })}
      </div>
      {screens.isError ? <p className="text-sm text-destructive">{screens.error instanceof Error ? screens.error.message : "No se pudieron cargar las pantallas"}</p> : null}
    </div>
  );
}
