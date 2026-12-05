"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { jsonInit, signageApi } from "@/components/signage/api";
import { SignagePlayer } from "@/components/signage/player";
import type { PlaybackSlide, SignagePlaylist, SignagePromotion } from "@/components/signage/types";

type DraftItem = { promotionId: number; durationSeconds: number };

function fail(error: unknown) {
  toast.error(error instanceof Error ? error.message : "No se pudo guardar");
}

function promoOf(promotions: SignagePromotion[], id: number) {
  return promotions.find((promo) => promo.id === id) ?? null;
}

function draftOf(list: SignagePlaylist): DraftItem[] {
  return list.items.map((item) => ({ promotionId: item.promotionId, durationSeconds: item.durationSeconds }));
}

export function PlaylistsTab({ canWrite }: { canWrite: boolean }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [openId, setOpenId] = useState<number | null>(null);
  const [draft, setDraft] = useState<DraftItem[]>([]);
  const [saved, setSaved] = useState("[]");
  const lists = useQuery({ queryKey: ["signage-playlists"], queryFn: () => signageApi<SignagePlaylist[]>("/api/signage/playlists") });
  const promotions = useQuery({ queryKey: ["signage-promotions"], queryFn: () => signageApi<SignagePromotion[]>("/api/signage/promotions") });
  const catalog = promotions.data ?? [];
  const rows = lists.data ?? [];

  const save = useMutation({
    mutationFn: () => signageApi<{ id: number }>("/api/signage/playlists", jsonInit("POST", { name, is_active: true, transition: "fade" })),
    onSuccess: async (created) => {
      toast.success("Lista creada");
      setName("");
      setOpenId(created.id);
      setDraft([]);
      setSaved("[]");
      await queryClient.invalidateQueries({ queryKey: ["signage-playlists"] });
    },
    onError: fail,
  });

  const update = useMutation({
    mutationFn: (list: SignagePlaylist) => signageApi(`/api/signage/playlists/${list.id}`, jsonInit("PATCH", {
      name: list.name,
      description: list.description,
      transition: list.transition,
      is_active: list.isActive,
    })),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["signage-playlists"] });
    },
    onError: fail,
  });

  const duplicate = useMutation({
    mutationFn: (list: SignagePlaylist) => signageApi("/api/signage/playlists", jsonInit("POST", { duplicate_of: list.id, name: `${list.name} copia` })),
    onSuccess: async () => {
      toast.success("Lista duplicada");
      await queryClient.invalidateQueries({ queryKey: ["signage-playlists"] });
    },
    onError: fail,
  });

  const remove = useMutation({
    mutationFn: (id: number) => signageApi(`/api/signage/playlists/${id}`, { method: "DELETE" }),
    onSuccess: async () => {
      toast.success("Lista eliminada");
      setOpenId(null);
      setDraft([]);
      setSaved("[]");
      await queryClient.invalidateQueries({ queryKey: ["signage-playlists"] });
    },
    onError: fail,
  });

  const saveItems = useMutation({
    mutationFn: (body: { id: number; items: DraftItem[] }) => signageApi(`/api/signage/playlists/${body.id}/items`, jsonInit("PUT", { items: body.items })),
    onSuccess: async (_saved, body) => {
      const key = JSON.stringify(body.items);
      setSaved(key);
      toast.success("Lista guardada");
      await queryClient.invalidateQueries({ queryKey: ["signage-playlists"] });
    },
    onError: fail,
  });

  useEffect(() => {
    if (openId != null || rows.length === 0) return;
    const first = rows[0];
    const next = draftOf(first);
    setOpenId(first.id);
    setDraft(next);
    setSaved(JSON.stringify(next));
  }, [openId, rows]);

  function choose(list: SignagePlaylist) {
    if (list.id === openId) return;
    if (draftKey !== saved && !window.confirm("Hay cambios sin guardar. ¿Descartarlos?")) return;
    const next = draftOf(list);
    setOpenId(list.id);
    setDraft(next);
    setSaved(JSON.stringify(next));
  }

  function move(index: number, direction: -1 | 1) {
    const next = index + direction;
    if (next < 0 || next >= draft.length) return;
    const copy = [...draft];
    const [item] = copy.splice(index, 1);
    copy.splice(next, 0, item);
    setDraft(copy);
  }

  const openList = rows.find((list) => list.id === openId) ?? null;
  const draftKey = JSON.stringify(draft);
  const dirty = draftKey !== saved;
  const ready = draft.every((item) => Number.isInteger(item.durationSeconds) && item.durationSeconds >= 3 && item.durationSeconds <= 180);
  const preview: PlaybackSlide[] = draft.flatMap((item, index) => {
    const promo = promoOf(catalog, item.promotionId);
    if (!promo) return [];
    return [{
      id: index + 1,
      durationSeconds: item.durationSeconds,
      contentType: promo.contentType,
      title: promo.title,
      description: promo.description,
      imageUrl: promo.imageUrl,
      price: promo.price,
      highlight: promo.highlight,
    }];
  });
  const available = catalog.filter((promo) => !draft.some((item) => item.promotionId === promo.id));

  return (
    <div className="grid gap-6">
      <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => { event.preventDefault(); save.mutate(); }}>
        <div className="grid min-w-56 flex-1 gap-1.5">
          <Label htmlFor="list-name">Nueva lista</Label>
          <Input id="list-name" value={name} placeholder="Almuerzo, noche, torneo…" disabled={!canWrite} onChange={(event) => setName(event.target.value)} />
        </div>
        <Button type="submit" disabled={!canWrite || save.isPending || !name.trim()}>Crear</Button>
      </form>

      {rows.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {rows.map((list) => (
            <button
              key={list.id}
              type="button"
              className={`rounded-full border px-3 py-1.5 text-sm ${list.id === openId ? "border-primary bg-primary text-primary-foreground" : "bg-background"}`}
              onClick={() => choose(list)}
            >
              {list.name}
              <span className="ml-2 opacity-70">{list.items.length}</span>
            </button>
          ))}
        </div>
      ) : lists.isLoading ? null : (
        <p className="text-sm text-muted-foreground">Todavía no hay listas. Creá una y sumale carteles.</p>
      )}

      {openList ? (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
          <section className="grid gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-medium">{openList.name}</h3>
                <p className="text-sm text-muted-foreground">El orden de arriba hacia abajo es el orden en la pantalla.</p>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <label className="flex items-center gap-2">
                  Paso
                  <select
                    className="rounded-md border bg-background px-2 py-1"
                    value={openList.transition}
                    disabled={!canWrite}
                    onChange={(event) => update.mutate({ ...openList, transition: event.target.value === "cut" ? "cut" : "fade" })}
                  >
                    <option value="fade">Fundido</option>
                    <option value="cut">Corte</option>
                  </select>
                </label>
                <label className="flex items-center gap-2">
                  <Switch checked={openList.isActive} disabled={!canWrite} onCheckedChange={(checked) => update.mutate({ ...openList, isActive: checked })} />
                  Activa
                </label>
                <Button type="button" size="sm" variant="outline" disabled={!canWrite} onClick={() => duplicate.mutate(openList)}>Duplicar</Button>
                <Button type="button" size="sm" variant="outline" disabled={!canWrite} onClick={() => remove.mutate(openList.id)}>Eliminar</Button>
              </div>
            </div>

            {draft.length === 0 ? (
              <p className="rounded-md border border-dashed px-3 py-8 text-center text-sm text-muted-foreground">Esta lista está vacía. Agregá un cartel de la columna de al lado.</p>
            ) : (
              <ol className="grid gap-2">
                {draft.map((item, index) => {
                  const promo = promoOf(catalog, item.promotionId);
                  return (
                    <li key={item.promotionId} className="flex flex-wrap items-center gap-3 rounded-md border bg-card p-2">
                      <span className="w-6 text-center text-sm text-muted-foreground">{index + 1}</span>
                      <div className="h-12 w-20 shrink-0 overflow-hidden rounded bg-black">
                        {promo?.imageUrl ? <img src={promo.imageUrl} alt="" className="h-full w-full object-contain" /> : null}
                      </div>
                      <p className="min-w-0 flex-1 truncate text-sm font-medium">{promo?.name ?? "Promoción"}</p>
                      <label className="flex items-center gap-1 text-xs text-muted-foreground">
                        <Input
                          className="h-8 w-16"
                          inputMode="numeric"
                          aria-label={`Segundos de ${promo?.name ?? "la promoción"}`}
                          value={item.durationSeconds}
                          disabled={!canWrite}
                          onChange={(event) => {
                            const durationSeconds = Number(event.target.value);
                            setDraft(draft.map((current, currentIndex) => currentIndex === index ? { ...current, durationSeconds } : current));
                          }}
                        />
                        seg
                      </label>
                      <div className="flex gap-1">
                        <Button type="button" size="sm" variant="outline" disabled={!canWrite || index === 0} onClick={() => move(index, -1)}>Subir</Button>
                        <Button type="button" size="sm" variant="outline" disabled={!canWrite || index === draft.length - 1} onClick={() => move(index, 1)}>Bajar</Button>
                        <Button type="button" size="sm" variant="outline" disabled={!canWrite} onClick={() => setDraft(draft.filter((current) => current.promotionId !== item.promotionId))}>Quitar</Button>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <Button
                type="button"
                disabled={!canWrite || !dirty || !ready || saveItems.isPending}
                onClick={() => saveItems.mutate({ id: openList.id, items: draft })}
              >
                Guardar lista
              </Button>
              {!ready ? <p className="text-sm text-muted-foreground">Cada cartel se muestra entre 3 y 180 segundos.</p> : null}
              {ready && dirty ? <p className="text-sm text-muted-foreground">Hay cambios sin guardar.</p> : null}
            </div>
          </section>

          <aside className="grid gap-4">
            <div>
              <p className="mb-2 text-sm font-medium">Agregar</p>
              {available.length === 0 ? (
                <p className="text-sm text-muted-foreground">No quedan carteles fuera de esta lista.</p>
              ) : (
                <div className="grid gap-1">
                  {available.map((promo) => (
                    <button
                      key={promo.id}
                      type="button"
                      disabled={!canWrite}
                      className="flex items-center gap-2 rounded-md border px-2 py-1.5 text-left text-sm disabled:opacity-50"
                      onClick={() => setDraft([...draft, { promotionId: promo.id, durationSeconds: 10 }])}
                    >
                      <span className="h-8 w-12 shrink-0 overflow-hidden rounded bg-black">
                        <img src={promo.imageUrl} alt="" className="h-full w-full object-contain" />
                      </span>
                      <span className="min-w-0 flex-1 truncate">{promo.name}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <SignagePlayer mode="preview" items={preview} transition={openList.transition} fallback={{ name: openList.name, logoUrl: null }} />
          </aside>
        </div>
      ) : null}
      {lists.isError ? <p className="text-sm text-destructive">{lists.error instanceof Error ? lists.error.message : "No se pudieron cargar las listas"}</p> : null}
    </div>
  );
}
