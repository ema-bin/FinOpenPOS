"use client";

import { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2Icon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { PUBLIC_AMENITIES } from "@/lib/public-portal/amenities";
import { normalizePublicSlug, publicSlugError, suggestPublicSlug } from "@/lib/public-portal/slug";
import type { ClubPublicAdminView } from "@/lib/public-portal/store";
import { ARGENTINE_PROVINCES } from "@/lib/whatsapp-cloud/club-settings";

const QUERY_KEY = ["club-public-page"];

function origin(): string {
  const configured = (process.env.NEXT_PUBLIC_SITE_URL ?? "").trim().replace(/\/$/, "");
  if (configured) return configured;
  if (typeof window !== "undefined") return window.location.origin;
  return "";
}

async function readPage(response: Response): Promise<ClubPublicAdminView> {
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.error ?? "No se pudo cargar la página pública");
  return body.page as ClubPublicAdminView;
}

export function ClubPublicPageSettings({ canWrite }: { canWrite: boolean }) {
  const queryClient = useQueryClient();
  const { data, isLoading, isError, error } = useQuery({
    queryKey: QUERY_KEY,
    queryFn: async () => readPage(await fetch("/api/club/public-page", { cache: "no-store" })),
  });
  const [draft, setDraft] = useState<ClubPublicAdminView | null>(null);
  const [slugHint, setSlugHint] = useState<string | null>(null);
  const [qrHome, setQrHome] = useState<string | null>(null);
  const [qrSlots, setQrSlots] = useState<string | null>(null);
  const [closedDraft, setClosedDraft] = useState("");

  useEffect(() => {
    if (data) setDraft(data);
  }, [data]);

  const slug = draft?.slug ?? "";
  const homeUrl = slug ? `${origin()}/${slug}` : "";
  const slotsUrl = slug ? `${origin()}/${slug}/turnos` : "";

  useEffect(() => {
    if (!homeUrl) {
      setQrHome(null);
      setQrSlots(null);
      return;
    }
    let cancelled = false;
    Promise.all([
      QRCode.toDataURL(homeUrl, { width: 512, margin: 2, errorCorrectionLevel: "M" }),
      QRCode.toDataURL(slotsUrl, { width: 512, margin: 2, errorCorrectionLevel: "M" }),
    ])
      .then(([home, slots]) => {
        if (!cancelled) {
          setQrHome(home);
          setQrSlots(slots);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setQrHome(null);
          setQrSlots(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [homeUrl, slotsUrl]);

  const publicationLabel = useMemo(() => {
    if (!draft?.enabled) return "Deshabilitada";
    return draft.listed ? "Publicada y visible" : "Publicada no listada";
  }, [draft]);

  const save = useMutation({
    mutationFn: async (value: ClubPublicAdminView) =>
      readPage(
        await fetch("/api/club/public-page", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(value),
        })
      ),
    onSuccess: (saved) => {
      queryClient.setQueryData(QUERY_KEY, saved);
      setDraft(saved);
      toast.success("Página pública guardada.");
    },
    onError: (saveError) => toast.error(saveError instanceof Error ? saveError.message : "No se pudo guardar"),
  });

  async function checkSlug(value: string) {
    const normalized = normalizePublicSlug(value);
    const localError = publicSlugError(normalized);
    if (localError) {
      setSlugHint(localError);
      return;
    }
    const response = await fetch(`/api/club/public-page?slug=${encodeURIComponent(normalized)}`);
    const body = await response.json().catch(() => null);
    setSlugHint(body?.available ? "Slug disponible." : body?.error ?? "No se pudo validar el slug.");
  }

  async function downloadQr(url: string, filename: string, format: "png" | "svg") {
    if (format === "png") {
      const dataUrl = await QRCode.toDataURL(url, { width: 1024, margin: 2, errorCorrectionLevel: "M" });
      const link = document.createElement("a");
      link.href = dataUrl;
      link.download = filename;
      link.click();
      return;
    }
    const svg = await QRCode.toString(url, { type: "svg", margin: 2, errorCorrectionLevel: "M" });
    const blob = new Blob([svg], { type: "image/svg+xml" });
    const href = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = href;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(href);
  }

  if (isLoading || !draft) {
    return (
      <div className="flex justify-center py-8">
        {isError ? <p className="text-sm text-destructive">{error instanceof Error ? error.message : "Error"}</p> : <Loader2Icon className="h-5 w-5 animate-spin" />}
      </div>
    );
  }

  const set = <K extends keyof ClubPublicAdminView>(key: K, value: ClubPublicAdminView[K]) => {
    setDraft((current) => (current ? { ...current, [key]: value } : current));
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Publicación</CardTitle>
          <CardDescription>
            Estado actual: {publicationLabel}. Una página no listada sigue siendo pública para quien tenga el enlace o el QR, pero no aparece en el buscador.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <Label>Habilitar página pública</Label>
              <p className="text-sm text-muted-foreground">Si está apagada, el enlace y el QR no muestran el complejo.</p>
            </div>
            <Switch checked={draft.enabled} disabled={!canWrite} onCheckedChange={(value) => set("enabled", value)} />
          </div>
          <div className="flex items-center justify-between gap-3">
            <div>
              <Label>Aparecer en el buscador</Label>
              <p className="text-sm text-muted-foreground">Solo aplica si la página está habilitada.</p>
            </div>
            <Switch
              checked={draft.listed}
              disabled={!canWrite || !draft.enabled}
              onCheckedChange={(value) => set("listed", value)}
            />
          </div>
          <div className="grid gap-2">
            <Label>Slug personalizado</Label>
            <div className="flex gap-2">
              <Input
                value={draft.slug ?? ""}
                disabled={!canWrite}
                onChange={(event) => set("slug", normalizePublicSlug(event.target.value) || event.target.value)}
                onBlur={() => draft.slug && void checkSlug(draft.slug)}
              />
              <Button
                type="button"
                variant="outline"
                disabled={!canWrite}
                onClick={() => {
                  const suggested = draft.suggestedSlug || suggestPublicSlug(draft.clubName);
                  set("slug", suggested);
                  void checkSlug(suggested);
                }}
              >
                Sugerir
              </Button>
            </div>
            {slugHint ? <p className="text-sm text-muted-foreground">{slugHint}</p> : null}
          </div>
          {homeUrl ? (
            <div className="space-y-3 rounded-lg border p-3 text-sm">
              <p className="break-all">{homeUrl}</p>
              <p className="break-all">{slotsUrl}</p>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" onClick={() => void navigator.clipboard.writeText(homeUrl).then(() => toast.success("Enlace copiado"))}>
                  Copiar página
                </Button>
                <Button type="button" variant="outline" onClick={() => void navigator.clipboard.writeText(slotsUrl).then(() => toast.success("Enlace copiado"))}>
                  Copiar turnos
                </Button>
                <Button type="button" variant="outline" asChild>
                  <a href={`${homeUrl}${draft.enabled ? "" : "?preview=1"}`} target="_blank" rel="noreferrer">
                    Abrir página
                  </a>
                </Button>
                <Button type="button" variant="outline" asChild>
                  <a href={`${homeUrl}?preview=1`} target="_blank" rel="noreferrer">
                    Vista previa
                  </a>
                </Button>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                {qrHome ? (
                  <div className="space-y-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={qrHome} alt="QR de la página del complejo" className="h-36 w-36" />
                    <div className="flex gap-2">
                      <Button type="button" size="sm" variant="outline" onClick={() => void downloadQr(homeUrl, `${slug}-pagina.png`, "png")}>
                        PNG
                      </Button>
                      <Button type="button" size="sm" variant="outline" onClick={() => void downloadQr(homeUrl, `${slug}-pagina.svg`, "svg")}>
                        SVG
                      </Button>
                    </div>
                  </div>
                ) : null}
                {qrSlots ? (
                  <div className="space-y-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={qrSlots} alt="QR de turnos" className="h-36 w-36" />
                    <div className="flex gap-2">
                      <Button type="button" size="sm" variant="outline" onClick={() => void downloadQr(slotsUrl, `${slug}-turnos.png`, "png")}>
                        PNG
                      </Button>
                      <Button type="button" size="sm" variant="outline" onClick={() => void downloadQr(slotsUrl, `${slug}-turnos.svg`, "svg")}>
                        SVG
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Identidad visual</CardTitle>
          <CardDescription>Si dejás un campo vacío, se usa el nombre, el logo o la imagen de fondo ya cargados en la ficha.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-2">
            <Label>Nombre público</Label>
            <Input value={draft.public_name ?? ""} disabled={!canWrite} onChange={(event) => set("public_name", event.target.value)} placeholder={draft.clubName} />
          </div>
          <div className="grid gap-2">
            <Label>Imagen de portada</Label>
            <Input value={draft.cover_url ?? ""} disabled={!canWrite} onChange={(event) => set("cover_url", event.target.value)} placeholder={draft.shareBackgroundUrl ?? "URL de la portada"} />
            {draft.shareBackgroundUrl ? (
              <Button type="button" variant="outline" disabled={!canWrite} onClick={() => set("cover_url", draft.shareBackgroundUrl)}>
                Usar imagen de fondo actual
              </Button>
            ) : null}
          </div>
          <div className="grid gap-2">
            <Label>Descripción breve</Label>
            <Input value={draft.short_description ?? ""} disabled={!canWrite} onChange={(event) => set("short_description", event.target.value)} />
          </div>
          <div className="grid gap-2">
            <Label>Descripción ampliada</Label>
            <Textarea value={draft.description ?? ""} disabled={!canWrite} onChange={(event) => set("description", event.target.value)} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Información y contacto</CardTitle>
          <CardDescription>Publicá solo teléfonos de atención del complejo. No uses números personales de empleados.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-2">
            <Label>Dirección</Label>
            <Input value={draft.address ?? ""} disabled={!canWrite} onChange={(event) => set("address", event.target.value)} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label>Localidad</Label>
              <Input value={draft.city ?? ""} disabled={!canWrite} onChange={(event) => set("city", event.target.value)} />
            </div>
            <div className="grid gap-2">
              <Label>Provincia</Label>
              <select
                className="h-10 rounded-md border bg-background px-3 text-sm"
                value={draft.province ?? ""}
                disabled={!canWrite}
                onChange={(event) => set("province", event.target.value)}
              >
                <option value="">Elegir</option>
                {ARGENTINE_PROVINCES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid gap-2">
            <Label>WhatsApp público</Label>
            <Input value={draft.public_whatsapp ?? ""} disabled={!canWrite} onChange={(event) => set("public_whatsapp", event.target.value)} placeholder="Ej. 2923 15 123456" />
          </div>
          <div className="grid gap-2">
            <Label>Teléfono público</Label>
            <Input value={draft.public_phone ?? ""} disabled={!canWrite} onChange={(event) => set("public_phone", event.target.value)} />
          </div>
          <div className="grid gap-2">
            <Label>Google Maps</Label>
            <Input value={draft.maps_url ?? ""} disabled={!canWrite} onChange={(event) => set("maps_url", event.target.value)} />
          </div>
          <div className="grid gap-2">
            <Label>Instagram</Label>
            <Input value={draft.instagram_url ?? ""} disabled={!canWrite} onChange={(event) => set("instagram_url", event.target.value)} />
          </div>
          <div className="grid gap-2">
            <Label>Sitio web</Label>
            <Input value={draft.website_url ?? ""} disabled={!canWrite} onChange={(event) => set("website_url", event.target.value)} />
          </div>
          <div className="grid gap-2">
            <Label>Horarios generales</Label>
            <Input value={draft.opening_hours ?? ""} disabled={!canWrite} onChange={(event) => set("opening_hours", event.target.value)} />
          </div>
          <div className="grid gap-2">
            <Label>Características y servicios</Label>
            <div className="grid gap-2 sm:grid-cols-2">
              {PUBLIC_AMENITIES.map((item) => {
                const checked = (draft.amenities ?? []).includes(item.id);
                return (
                  <label key={item.id} className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={checked}
                      disabled={!canWrite}
                      onCheckedChange={(value) => {
                        const next = new Set(draft.amenities ?? []);
                        if (value) next.add(item.id);
                        else next.delete(item.id);
                        set("amenities", Array.from(next));
                      }}
                    />
                    {item.label}
                  </label>
                );
              })}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Disponibilidad</CardTitle>
          <CardDescription>La consulta pública solo lee el calendario ya generado. No crea turnos ni reservas.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <ToggleRow label="Habilitar consulta pública de disponibilidad" checked={draft.availability_enabled} disabled={!canWrite} onChange={(value) => set("availability_enabled", value)} />
          <ToggleRow label="Mostrar precios" hint="Si está apagado, los precios no se envían al navegador." checked={draft.show_prices} disabled={!canWrite} onChange={(value) => set("show_prices", value)} />
          <ToggleRow label="Mostrar horarios ocupados" hint="Habilita la grilla completa. Los ocupados no muestran datos de jugadores." checked={draft.show_occupied} disabled={!canWrite} onChange={(value) => set("show_occupied", value)} />
          <ToggleRow label="Permitir solicitudes por WhatsApp" hint="Usa el WhatsApp público del complejo. No envía mensajes automáticos." checked={draft.whatsapp_requests_enabled} disabled={!canWrite} onChange={(value) => set("whatsapp_requests_enabled", value)} />
          <div className="grid gap-2">
            <Label>Mensaje inicial de WhatsApp</Label>
            <Input value={draft.whatsapp_message_prefix ?? ""} disabled={!canWrite} onChange={(event) => set("whatsapp_message_prefix", event.target.value)} placeholder="Hola, quisiera reservar" />
          </div>
          <div className="grid gap-2">
            <Label>Mensaje informativo</Label>
            <Input value={draft.info_message ?? ""} disabled={!canWrite} onChange={(event) => set("info_message", event.target.value)} />
          </div>
          <div className="grid gap-2">
            <Label>Canchas visibles</Label>
            <p className="text-sm text-muted-foreground">Si no marcás ninguna, se muestran todas las canchas activas.</p>
            {draft.courts.map((court) => {
              const checked = draft.courtIds.includes(court.id);
              return (
                <label key={court.id} className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={checked}
                    disabled={!canWrite || !court.isActive}
                    onCheckedChange={(value) => {
                      const next = new Set(draft.courtIds);
                      if (value) next.add(court.id);
                      else next.delete(court.id);
                      set("courtIds", Array.from(next));
                    }}
                  />
                  {court.name}
                  {!court.isActive ? " (inactiva)" : ""}
                </label>
              );
            })}
          </div>
          <div className="grid gap-2">
            <Label>Fechas cerradas</Label>
            <div className="flex gap-2">
              <Input type="date" value={closedDraft} disabled={!canWrite} onChange={(event) => setClosedDraft(event.target.value)} />
              <Button
                type="button"
                variant="outline"
                disabled={!canWrite || !closedDraft}
                onClick={() => {
                  if (!draft.closedDates.includes(closedDraft)) set("closedDates", [...draft.closedDates, closedDraft].sort());
                  setClosedDraft("");
                }}
              >
                Agregar
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              {draft.closedDates.map((date) => (
                <button
                  key={date}
                  type="button"
                  className="rounded-full border px-3 py-1 text-sm"
                  disabled={!canWrite}
                  onClick={() => set("closedDates", draft.closedDates.filter((item) => item !== date))}
                >
                  {date} ×
                </button>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Publicidades</CardTitle>
          <CardDescription>Solo se muestran las publicidades activas marcadas para la página pública. No se publican automáticamente.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <ToggleRow label="Mostrar publicidades en la página pública" checked={draft.show_ads} disabled={!canWrite} onChange={(value) => set("show_ads", value)} />
          {draft.ads.length === 0 ? <p className="text-sm text-muted-foreground">No hay publicidades cargadas.</p> : null}
          {draft.ads.map((ad) => (
            <p key={ad.id} className="text-sm">
              {ad.name}: {ad.isActive ? "activa" : "inactiva"} · {ad.showOnPublicPage ? "visible en la web" : "oculta en la web"}
            </p>
          ))}
        </CardContent>
      </Card>

      {canWrite ? (
        <Button type="button" onClick={() => save.mutate(draft)} disabled={save.isPending}>
          {save.isPending ? <Loader2Icon className="mr-2 h-4 w-4 animate-spin" /> : null}
          Guardar página pública
        </Button>
      ) : null}
    </div>
  );
}

function ToggleRow({
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  disabled: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div>
        <Label>{label}</Label>
        {hint ? <p className="text-sm text-muted-foreground">{hint}</p> : null}
      </div>
      <Switch checked={checked} disabled={disabled} onCheckedChange={onChange} />
    </div>
  );
}
