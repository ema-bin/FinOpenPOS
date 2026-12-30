"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2Icon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { CollapsibleSettingsSection } from "@/components/club/CollapsibleSettingsSection";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type { ClubPlayerAccountSettingsInput } from "@/lib/player-accounts/flags";
import type { ClubPlayerAccountSettingsView } from "@/lib/player-accounts/club-settings";

const QUERY_KEY = ["club-player-account-settings"];
const BOOKING_SCRIPT = "scripts/add-player-online-booking.sql";
const CANCELLATION_SCRIPT = "scripts/add-player-online-cancellation.sql";

async function readSettings(response: Response, fallback: string): Promise<ClubPlayerAccountSettingsView> {
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.error ?? fallback);
  return body.settings as ClubPlayerAccountSettingsView;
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

export function ClubPlayerAccountSettings({ canWrite }: { canWrite: boolean }) {
  const queryClient = useQueryClient();
  const { data, isLoading, isError, error } = useQuery({
    queryKey: QUERY_KEY,
    queryFn: async () =>
      readSettings(
        await fetch("/api/club/player-accounts/settings", { cache: "no-store" }),
        "No se pudo cargar cuentas y reservas online",
      ),
  });
  const [draft, setDraft] = useState<ClubPlayerAccountSettingsInput | null>(null);

  useEffect(() => {
    if (data) setDraft(data.settings);
  }, [data]);

  const save = useMutation({
    mutationFn: async (value: ClubPlayerAccountSettingsInput) =>
      readSettings(
        await fetch("/api/club/player-accounts/settings", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            accounts_enabled: value.accountsEnabled,
            link_requests_enabled: value.linkRequestsEnabled,
            invitations_enabled: value.invitationsEnabled,
            qr_enabled: value.qrEnabled,
            online_booking_enabled: value.onlineBookingEnabled,
            online_cancellation_enabled: value.onlineCancellationEnabled,
          }),
        }),
        "No se pudo guardar",
      ),
    onSuccess: (saved) => {
      queryClient.setQueryData(QUERY_KEY, (current: ClubPlayerAccountSettingsView | undefined) =>
        current ? { ...saved } : saved,
      );
      setDraft(saved.settings);
      toast.success("Cuentas y reservas online guardadas.");
    },
    onError: (saveError) =>
      toast.error(saveError instanceof Error ? saveError.message : "No se pudo guardar"),
  });

  if (isLoading || !draft || !data) {
    return (
      <div className="flex justify-center py-8">
        {isError ? (
          <p className="text-sm text-destructive">{error instanceof Error ? error.message : "Error"}</p>
        ) : (
          <Loader2Icon className="h-5 w-5 animate-spin" />
        )}
      </div>
    );
  }

  const set = <K extends keyof ClubPlayerAccountSettingsInput>(
    key: K,
    value: ClubPlayerAccountSettingsInput[K],
  ) => setDraft((current) => (current ? { ...current, [key]: value } : current));

  const dirty = JSON.stringify(draft) !== JSON.stringify(data.settings);
  const accountsOff = !draft.accountsEnabled;

  const platformNotes: string[] = [];
  if (!data.slugAllowed) platformNotes.push("este complejo no está en la lista de slugs habilitados por la plataforma");
  if (draft.accountsEnabled && !data.global.accounts)
    platformNotes.push("las cuentas de jugadores están apagadas en la plataforma");
  if (draft.onlineBookingEnabled && !data.effective.onlineBooking) {
    if (!data.global.onlineBooking) platformNotes.push("la reserva online está apagada en la plataforma");
    if (data.global.onlineBooking && !data.platformReservationsEnabled)
      platformNotes.push("las reservas de cancha están apagadas en la plataforma");
    if (data.platformReservationsEnabled && !data.reservationsModuleEnabled)
      platformNotes.push("el módulo de reservas está apagado en Canchas");
  }
  if (draft.onlineCancellationEnabled && !data.effective.onlineCancellation && !data.global.onlineCancellation)
    platformNotes.push("la cancelación online está apagada en la plataforma");

  return (
    <CollapsibleSettingsSection
      title="Cuentas de jugadores y reservas online"
      description="Se aplica a la página pública de este complejo. El jugador tiene que ingresar y vincular su ficha para reservar un turno."
      summary={
        draft.accountsEnabled
          ? draft.onlineBookingEnabled
            ? "Reservas online activadas"
            : "Reservas online apagadas"
          : "Cuentas apagadas"
      }
    >
        {platformNotes.length > 0 ? (
          <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950">
            Guardás la configuración de tu club, pero hoy no surte efecto porque {platformNotes.join("; ")}.
          </p>
        ) : null}

        <ToggleRow
          label="Cuentas de jugadores"
          hint="Permite ingresar desde la página pública y vincular la ficha del jugador."
          checked={draft.accountsEnabled}
          disabled={!canWrite}
          onChange={(checked) =>
            setDraft((current) =>
              current
                ? {
                    ...current,
                    accountsEnabled: checked,
                    ...(checked
                      ? {}
                      : {
                          linkRequestsEnabled: false,
                          invitationsEnabled: false,
                          qrEnabled: false,
                          onlineBookingEnabled: false,
                          onlineCancellationEnabled: false,
                        }),
                  }
                : current,
            )
          }
        />
        <ToggleRow
          label="Solicitudes de vinculación"
          hint="El jugador pide vincular su ficha y el club la aprueba desde Clientes."
          checked={draft.linkRequestsEnabled}
          disabled={!canWrite || accountsOff}
          onChange={(checked) => set("linkRequestsEnabled", checked)}
        />
        <ToggleRow
          label="Invitaciones"
          hint="Enlace generado desde Clientes para que el jugador vincule su ficha."
          checked={draft.invitationsEnabled}
          disabled={!canWrite || accountsOff}
          onChange={(checked) => set("invitationsEnabled", checked)}
        />
        <ToggleRow
          label="QR presencial"
          hint="Vinculación escaneando el QR en el club."
          checked={draft.qrEnabled}
          disabled={!canWrite || accountsOff}
          onChange={(checked) => set("qrEnabled", checked)}
        />
        <ToggleRow
          label="Reservas online"
          hint={
            data.onlineBookingColumnAvailable
              ? "Un jugador logueado y vinculado puede reservar turnos desde la página pública."
              : `Falta aplicar ${BOOKING_SCRIPT}`
          }
          checked={draft.onlineBookingEnabled}
          disabled={!canWrite || accountsOff || !data.onlineBookingColumnAvailable}
          onChange={(checked) => set("onlineBookingEnabled", checked)}
        />
        <ToggleRow
          label="Cancelación online"
          hint={
            data.onlineCancellationColumnAvailable
              ? "El jugador puede cancelar sus reservas desde Mis turnos, con 24 hs de anticipación (los turnos fijos se coordinan con el complejo)."
              : `Falta aplicar ${CANCELLATION_SCRIPT}`
          }
          checked={draft.onlineCancellationEnabled}
          disabled={!canWrite || accountsOff || !data.onlineCancellationColumnAvailable}
          onChange={(checked) => set("onlineCancellationEnabled", checked)}
        />

        {canWrite ? (
          <Button type="button" onClick={() => save.mutate(draft)} disabled={save.isPending || !dirty}>
            {save.isPending ? <Loader2Icon className="mr-2 h-4 w-4 animate-spin" /> : null}
            Guardar cuentas y reservas
          </Button>
        ) : null}
    </CollapsibleSettingsSection>
  );
}
