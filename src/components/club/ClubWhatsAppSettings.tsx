"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import QRCode from "qrcode";
import { CopyIcon, DownloadIcon, ExternalLinkIcon, Loader2Icon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  ARGENTINE_PROVINCES,
  effectiveClubName,
  type ClubWhatsAppSettingsInput,
  type ClubWhatsAppSettingsView,
} from "@/lib/whatsapp-cloud/club-settings";

const QUERY_KEY = ["club-whatsapp-settings"];

async function readSettings(response: Response, fallback: string): Promise<ClubWhatsAppSettingsView> {
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.error ?? fallback);
  return body.settings as ClubWhatsAppSettingsView;
}

function toDraft(view: ClubWhatsAppSettingsView): ClubWhatsAppSettingsInput {
  return {
    enabled: view.enabled,
    publiclyListed: view.publiclyListed,
    publicName: view.publicName,
    city: view.city,
    province: view.province,
    adminWhatsappPhone: view.adminWhatsappPhone,
    availabilityEnabled: view.availabilityEnabled,
    bookingsEnabled: view.bookingsEnabled,
    myBookingsEnabled: view.myBookingsEnabled,
    cancellationsEnabled: view.cancellationsEnabled,
    showPrices: view.showPrices,
    minBookingNoticeMinutes: view.minBookingNoticeMinutes,
    minCancelNoticeMinutes: view.minCancelNoticeMinutes,
    maxFutureBookings: view.maxFutureBookings,
    allowNewPlayers: view.allowNewPlayers,
    courtsMode: view.courtsMode,
    courtIds: view.courtIds,
  };
}

function slug(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function ClubWhatsAppSettings({ canWrite }: { canWrite: boolean }) {
  const queryClient = useQueryClient();
  const { data, isLoading, isError, error } = useQuery({
    queryKey: QUERY_KEY,
    queryFn: async () => readSettings(await fetch("/api/club/whatsapp/settings", { cache: "no-store" }), "No se pudo cargar WhatsApp"),
  });
  const [draft, setDraft] = useState<ClubWhatsAppSettingsInput | null>(null);
  const [qr, setQr] = useState<string | null>(null);

  useEffect(() => {
    if (data) setDraft(toDraft(data));
  }, [data]);

  useEffect(() => {
    if (!data?.link) {
      setQr(null);
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(data.link, { width: 512, margin: 2, errorCorrectionLevel: "M" })
      .then((url) => {
        if (!cancelled) setQr(url);
      })
      .catch(() => {
        if (!cancelled) setQr(null);
      });
    return () => {
      cancelled = true;
    };
  }, [data?.link]);

  const save = useMutation({
    mutationFn: async (value: ClubWhatsAppSettingsInput) =>
      readSettings(
        await fetch("/api/club/whatsapp/settings", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(value),
        }),
        "No se pudo guardar"
      ),
    onSuccess: (saved) => {
      queryClient.setQueryData(QUERY_KEY, saved);
      toast.success("WhatsApp guardado.");
    },
    onError: (saveError) => toast.error(saveError instanceof Error ? saveError.message : "No se pudo guardar"),
  });

  if (isLoading || !draft || !data) {
    return (
      <div className="flex justify-center py-8">
        {isError ? (
          <p className="text-sm text-destructive">{error instanceof Error ? error.message : "No se pudo cargar"}</p>
        ) : (
          <Loader2Icon className="h-5 w-5 animate-spin" />
        )}
      </div>
    );
  }

  const set = <K extends keyof ClubWhatsAppSettingsInput>(key: K, value: ClubWhatsAppSettingsInput[K]) =>
    setDraft((current) => (current ? { ...current, [key]: value } : current));

  const dirty = JSON.stringify(draft) !== JSON.stringify(toDraft(data));
  const name = effectiveClubName(data);

  const copyLink = async () => {
    if (!data.link) return;
    try {
      await navigator.clipboard.writeText(data.link);
      toast.success("Link copiado.");
    } catch {
      toast.error("No se pudo copiar el link");
    }
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Atención por WhatsApp</CardTitle>
          <CardDescription>
            Los jugadores escriben al WhatsApp de PadelCentral y eligen tu complejo. No hace falta configurar nada en Meta.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <Label htmlFor="wa-enabled">Habilitar atención por WhatsApp</Label>
              <p className="text-sm text-muted-foreground">
                Si está apagado, el complejo no se puede elegir por búsqueda, por link ni por preferencias anteriores.
              </p>
            </div>
            <Switch
              id="wa-enabled"
              checked={draft.enabled}
              disabled={!canWrite}
              onCheckedChange={(checked) =>
                setDraft((current) =>
                  current ? { ...current, enabled: checked, publiclyListed: checked && current.publiclyListed } : current
                )
              }
            />
          </div>

          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <Label htmlFor="wa-listed">Aparecer en las búsquedas</Label>
              <p className="text-sm text-muted-foreground">
                Apagado: solo se llega con tu link o QR. Encendido: también aparece cuando alguien busca tu localidad.
              </p>
            </div>
            <Switch
              id="wa-listed"
              checked={draft.publiclyListed}
              disabled={!canWrite || !draft.enabled}
              onCheckedChange={(checked) => set("publiclyListed", checked)}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="wa-public-name">Nombre público</Label>
              <Input
                id="wa-public-name"
                value={draft.publicName ?? ""}
                placeholder={data.clubName}
                maxLength={80}
                disabled={!canWrite}
                onChange={(event) => set("publicName", event.target.value || null)}
              />
              <p className="text-xs text-muted-foreground">Si lo dejás vacío se usa el nombre de la ficha.</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="wa-city">Localidad</Label>
              <Input
                id="wa-city"
                value={draft.city ?? ""}
                placeholder="Ej.: Puan"
                maxLength={80}
                disabled={!canWrite}
                onChange={(event) => set("city", event.target.value || null)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="wa-province">Provincia</Label>
              <select
                id="wa-province"
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
                value={draft.province ?? ""}
                disabled={!canWrite}
                onChange={(event) => set("province", event.target.value || null)}
              >
                <option value="">Elegí una provincia</option>
                {ARGENTINE_PROVINCES.map((province) => (
                  <option key={province} value={province}>
                    {province}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="wa-admin-phone">WhatsApp de la administración</Label>
              <Input
                id="wa-admin-phone"
                value={draft.adminWhatsappPhone ?? ""}
                placeholder="Ej.: 2923 15-123456"
                disabled={!canWrite}
                onChange={(event) => set("adminWhatsappPhone", event.target.value || null)}
              />
              <p className="text-xs text-muted-foreground">
                Es independiente del número de PadelCentral. Solo se usa si el jugador pide hablar con el complejo.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Reservas por WhatsApp</CardTitle>
          <CardDescription>
            Estas opciones solo aplican si la atención por WhatsApp está habilitada. Las reservas empiezan apagadas.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {(
            [
              ["availabilityEnabled", "Consultar disponibilidad"],
              ["bookingsEnabled", "Reservar por WhatsApp"],
              ["myBookingsEnabled", "Ver reservas propias"],
              ["cancellationsEnabled", "Cancelar por WhatsApp"],
              ["showPrices", "Mostrar precios"],
              ["allowNewPlayers", "Permitir reservas de jugadores nuevos"],
            ] as const
          ).map(([key, label]) => (
            <div key={key} className="flex items-center justify-between gap-4">
              <Label htmlFor={`wa-${key}`}>{label}</Label>
              <Switch
                id={`wa-${key}`}
                checked={draft[key]}
                disabled={!canWrite || !draft.enabled}
                onCheckedChange={(checked) => set(key, checked)}
              />
            </div>
          ))}
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="wa-book-notice">Anticipación para reservar (minutos)</Label>
              <Input
                id="wa-book-notice"
                type="number"
                min={0}
                value={draft.minBookingNoticeMinutes}
                disabled={!canWrite}
                onChange={(event) => set("minBookingNoticeMinutes", Number(event.target.value))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="wa-cancel-notice">Anticipación para cancelar (minutos)</Label>
              <Input
                id="wa-cancel-notice"
                type="number"
                min={0}
                value={draft.minCancelNoticeMinutes}
                disabled={!canWrite}
                onChange={(event) => set("minCancelNoticeMinutes", Number(event.target.value))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="wa-max">Máximo de reservas futuras</Label>
              <Input
                id="wa-max"
                type="number"
                min={1}
                placeholder="Sin límite"
                value={draft.maxFutureBookings ?? ""}
                disabled={!canWrite}
                onChange={(event) => set("maxFutureBookings", event.target.value === "" ? null : Number(event.target.value))}
              />
              <p className="text-xs text-muted-foreground">Vacío = sin límite.</p>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="wa-courts-mode">Canchas habilitadas</Label>
            <select
              id="wa-courts-mode"
              className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
              value={draft.courtsMode}
              disabled={!canWrite}
              onChange={(event) => set("courtsMode", event.target.value === "selected" ? "selected" : "all")}
            >
              <option value="all">Todas las canchas activas</option>
              <option value="selected">Solo algunas</option>
            </select>
            {draft.courtsMode === "selected" ? (
              <div className="grid gap-2 sm:grid-cols-2">
                {data.courts.map((court) => (
                  <label key={court.id} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={draft.courtIds.includes(court.id)}
                      disabled={!canWrite}
                      onChange={(event) =>
                        set(
                          "courtIds",
                          event.target.checked ? [...draft.courtIds, court.id] : draft.courtIds.filter((id) => id !== court.id)
                        )
                      }
                    />
                    {court.name}
                  </label>
                ))}
              </div>
            ) : null}
          </div>
          {canWrite ? (
            <Button type="button" onClick={() => save.mutate(draft)} disabled={save.isPending || !dirty}>
              {save.isPending ? <Loader2Icon className="mr-2 h-4 w-4 animate-spin" /> : null}
              Guardar
            </Button>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Link y QR del complejo</CardTitle>
          <CardDescription>
            Abre el WhatsApp de PadelCentral con un mensaje que ya identifica a {name}. Funciona aunque el complejo no aparezca en las búsquedas.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {!data.enabled ? (
            <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950">
              La atención por WhatsApp está apagada: el link responde que el complejo no está disponible.
            </p>
          ) : null}
          {data.link ? (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="wa-link">Link</Label>
                <Input id="wa-link" value={data.link} readOnly onFocus={(event) => event.currentTarget.select()} />
                <p className="text-xs text-muted-foreground">
                  Mensaje precargado: “{data.prefilledMessage}”
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" onClick={copyLink}>
                  <CopyIcon className="mr-2 h-4 w-4" />
                  Copiar link
                </Button>
                <Button variant="outline" asChild>
                  <a href={data.link} target="_blank" rel="noopener noreferrer">
                    <ExternalLinkIcon className="mr-2 h-4 w-4" />
                    Probar link
                  </a>
                </Button>
                {qr ? (
                  <Button variant="outline" asChild>
                    <a href={qr} download={`whatsapp-${slug(name) || "complejo"}.png`}>
                      <DownloadIcon className="mr-2 h-4 w-4" />
                      Descargar QR
                    </a>
                  </Button>
                ) : null}
              </div>
              {qr ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={qr} alt={`QR de WhatsApp de ${name}`} className="h-48 w-48 rounded-md border bg-white p-2" />
              ) : null}
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              El número central de WhatsApp todavía no está configurado en la plataforma. Avisale a soporte.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
