import { createServiceClient } from "@/lib/supabase/service";
import { isCourtReservationsEnabledServer } from "@/lib/court-reservations-flag";
import {
  clubSlugAllowed,
  globalPlayerAccountFlags,
  onlineBookingEnabled,
  onlineCancellationEnabled,
  resolvePlayerAccountFlags,
  type ClubPlayerAccountSettings,
  type ClubPlayerAccountSettingsInput,
  type PlayerAccountFlags,
} from "./flags";
import { PlayerAccountError } from "./types";

const ACCOUNTS_SCRIPT = "scripts/add-player-accounts.sql";
const BOOKING_SCRIPT = "scripts/add-player-online-booking.sql";
const CANCELLATION_SCRIPT = "scripts/add-player-online-cancellation.sql";

export type ClubPlayerAccountSettingsView = {
  settings: ClubPlayerAccountSettingsInput;
  global: {
    accounts: boolean;
    linkRequests: boolean;
    invitations: boolean;
    qr: boolean;
    onlineBooking: boolean;
    onlineCancellation: boolean;
  };
  slugAllowed: boolean;
  reservationsModuleEnabled: boolean;
  platformReservationsEnabled: boolean;
  effective: {
    accounts: boolean;
    linkRequests: boolean;
    invitations: boolean;
    qr: boolean;
    onlineBooking: boolean;
    onlineCancellation: boolean;
  };
  onlineBookingColumnAvailable: boolean;
  onlineCancellationColumnAvailable: boolean;
};

function settingsError(error: { code?: string; message?: string } | null): PlayerAccountError | null {
  if (!error) return null;
  const message = error.message ?? "";
  // Primero las columnas: el mensaje de PostgREST también nombra la tabla.
  if (/online_cancellation_enabled/i.test(message)) {
    return new PlayerAccountError(`Falta aplicar ${CANCELLATION_SCRIPT}`, 503, "schema_missing");
  }
  if (/online_booking_enabled/i.test(message)) {
    return new PlayerAccountError(`Falta aplicar ${BOOKING_SCRIPT}`, 503, "schema_missing");
  }
  if (error.code === "42P01" || error.code === "PGRST205" || /club_player_account_settings/i.test(message)) {
    return new PlayerAccountError(`Falta aplicar ${ACCOUNTS_SCRIPT}`, 503, "schema_missing");
  }
  if (error.code === "42703" || error.code === "PGRST204") {
    return new PlayerAccountError(`Falta aplicar ${BOOKING_SCRIPT}`, 503, "schema_missing");
  }
  return new PlayerAccountError("No pudimos leer la configuración de jugadores.", 500, "club_settings_failed");
}

function inputFromRow(row: Record<string, unknown> | null): ClubPlayerAccountSettingsInput {
  const on = (key: string) => row?.[key] === true;
  return {
    accountsEnabled: on("accounts_enabled"),
    linkRequestsEnabled: on("link_requests_enabled"),
    invitationsEnabled: on("invitations_enabled"),
    qrEnabled: on("qr_enabled"),
    onlineBookingEnabled: on("online_booking_enabled"),
    onlineCancellationEnabled: on("online_cancellation_enabled"),
  };
}

async function buildSettingsView(
  service: ReturnType<typeof createServiceClient>,
  clubId: number,
  row: Record<string, unknown> | null,
): Promise<ClubPlayerAccountSettingsView> {
  const [{ data: page }, { data: clubRow }] = await Promise.all([
    service.from("club_public_pages").select("slug").eq("club_id", clubId).maybeSingle(),
    service.from("clubs").select("module_reservations").eq("id", clubId).maybeSingle(),
  ]);
  const slug = page?.slug ? String(page.slug) : null;
  const dbSettings: ClubPlayerAccountSettings = {
    accounts_enabled: row?.accounts_enabled === true,
    link_requests_enabled: row?.link_requests_enabled === true,
    invitations_enabled: row?.invitations_enabled === true,
    qr_enabled: row?.qr_enabled === true,
    online_booking_enabled: row?.online_booking_enabled === true,
    online_cancellation_enabled: row?.online_cancellation_enabled === true,
  };
  const resolved = resolvePlayerAccountFlags(slug, dbSettings);
  const global = globalPlayerAccountFlags();
  const platformReservationsEnabled = isCourtReservationsEnabledServer();
  const reservationsModuleEnabled = clubRow?.module_reservations !== false;
  return {
    settings: inputFromRow(row),
    global: {
      accounts: global.accounts,
      linkRequests: global.linkRequests,
      invitations: global.invitations,
      qr: global.qr,
      onlineBooking: onlineBookingEnabled(slug, { accounts_enabled: true, online_booking_enabled: true }),
      onlineCancellation: onlineCancellationEnabled(slug, { accounts_enabled: true, online_cancellation_enabled: true }),
    },
    slugAllowed: clubSlugAllowed(slug),
    reservationsModuleEnabled,
    platformReservationsEnabled,
    effective: {
      accounts: resolved.accounts,
      linkRequests: resolved.linkRequests,
      invitations: resolved.invitations,
      qr: resolved.qr,
      onlineBooking:
        onlineBookingEnabled(slug, dbSettings) && platformReservationsEnabled && reservationsModuleEnabled,
      onlineCancellation:
        onlineCancellationEnabled(slug, dbSettings) && platformReservationsEnabled && reservationsModuleEnabled,
    },
    onlineBookingColumnAvailable: row == null || "online_booking_enabled" in row,
    onlineCancellationColumnAvailable: row == null || "online_cancellation_enabled" in row,
  };
}

export async function loadClubPlayerAccountSettings(clubId: number): Promise<ClubPlayerAccountSettingsView> {
  const service = createServiceClient();
  const { data, error } = await service
    .from("club_player_account_settings")
    .select("*")
    .eq("club_id", clubId)
    .maybeSingle();
  const mapped = settingsError(error);
  if (mapped) throw mapped;
  return buildSettingsView(service, clubId, (data ?? null) as Record<string, unknown> | null);
}

export async function saveClubPlayerAccountSettings(
  clubId: number,
  input: ClubPlayerAccountSettingsInput,
): Promise<ClubPlayerAccountSettingsView> {
  const service = createServiceClient();
  const { data, error } = await service
    .from("club_player_account_settings")
    .upsert(
      {
        club_id: clubId,
        accounts_enabled: input.accountsEnabled,
        link_requests_enabled: input.linkRequestsEnabled,
        invitations_enabled: input.invitationsEnabled,
        qr_enabled: input.qrEnabled,
        online_booking_enabled: input.onlineBookingEnabled,
        online_cancellation_enabled: input.onlineCancellationEnabled,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "club_id" },
    )
    .select("*")
    .single();
  const mapped = settingsError(error);
  if (mapped) throw mapped;
  if (!data) throw new PlayerAccountError("No pudimos guardar la configuración de jugadores.", 500, "club_settings_failed");
  return buildSettingsView(service, clubId, data as Record<string, unknown>);
}

export async function loadClubAccountContext(slug: string): Promise<{
  clubId: number;
  slug: string;
  name: string;
  flags: PlayerAccountFlags;
  settings: ClubPlayerAccountSettings | null;
}> {
  const service = createServiceClient();
  const { data: page, error } = await service
    .from("club_public_pages")
    .select("club_id, slug, public_name, enabled")
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw new PlayerAccountError("No pudimos leer el complejo.", 500, "club_read_failed");
  if (!page?.enabled || !page.slug) throw new PlayerAccountError("No encontramos ese complejo.", 404, "club_not_found");

  const { data: club } = await service.from("clubs").select("id, name").eq("id", page.club_id).maybeSingle();
  const { data: settings } = await service
    .from("club_player_account_settings")
    .select("*")
    .eq("club_id", page.club_id)
    .maybeSingle();

  return {
    clubId: Number(page.club_id),
    slug: page.slug,
    name: (page.public_name || club?.name || "Complejo").trim(),
    flags: resolvePlayerAccountFlags(page.slug, settings),
    settings: settings ?? null,
  };
}

export async function loadClubAccountContextById(clubId: number): Promise<{
  clubId: number;
  slug: string | null;
  name: string;
  flags: PlayerAccountFlags;
  settings: ClubPlayerAccountSettings | null;
}> {
  const service = createServiceClient();
  const { data: page } = await service
    .from("club_public_pages")
    .select("club_id, slug, public_name")
    .eq("club_id", clubId)
    .maybeSingle();
  const { data: club } = await service.from("clubs").select("id, name").eq("id", clubId).maybeSingle();
  const { data: settings } = await service.from("club_player_account_settings").select("*").eq("club_id", clubId).maybeSingle();
  const slug = page?.slug ?? null;
  return {
    clubId,
    slug,
    name: (page?.public_name || club?.name || "Complejo").trim(),
    flags: resolvePlayerAccountFlags(slug, settings),
    settings: settings ?? null,
  };
}
