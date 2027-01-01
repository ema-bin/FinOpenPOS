import type { SupabaseClient } from "@supabase/supabase-js";
import { publicFailureMessage } from "@/lib/api-error";
import { whatsappCentralPhoneNumber } from "@/lib/whatsapp-cloud/config";
import {
  effectiveClubName,
  type ClubWhatsAppSettingsInput,
  type ClubWhatsAppSettingsView,
} from "@/lib/whatsapp-cloud/club-settings";
import {
  buildClubWhatsAppLink,
  clubLinkMessage,
  generatePublicCode,
} from "@/lib/whatsapp-cloud/conversation/club-link";

export const CONVERSATIONS_SCRIPT = "scripts/add-whatsapp-conversations.sql";
export const BOOKINGS_SCRIPT = "scripts/add-whatsapp-bookings.sql";

export class ClubWhatsAppSettingsError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "ClubWhatsAppSettingsError";
  }
}

function fail(error: { code?: string; message: string }): never {
  const missingSchema = ["42P01", "42703", "PGRST204", "PGRST205"].includes(error.code ?? "");
  if (missingSchema || /club_whatsapp_settings|club_whatsapp_courts|admin_whatsapp_phone|bookings_enabled/.test(error.message)) {
    const script = /admin_whatsapp_phone|bookings_enabled|club_whatsapp_courts/.test(error.message) ? BOOKINGS_SCRIPT : CONVERSATIONS_SCRIPT;
    throw new ClubWhatsAppSettingsError(`Falta aplicar ${script}`, 503);
  }
  console.error("club whatsapp settings:", error);
  throw new ClubWhatsAppSettingsError(publicFailureMessage(error), 500);
}

type SettingsRow = {
  enabled: boolean;
  publicly_listed: boolean;
  public_name: string | null;
  public_code: string;
  admin_whatsapp_phone?: string | null;
  availability_enabled?: boolean | null;
  bookings_enabled?: boolean | null;
  my_bookings_enabled?: boolean | null;
  cancellations_enabled?: boolean | null;
  show_prices?: boolean | null;
  min_booking_notice_minutes?: number | null;
  min_cancel_notice_minutes?: number | null;
  max_future_bookings?: number | null;
  allow_new_players?: boolean | null;
  whatsapp_courts_mode?: string | null;
};

const BASE_COLUMNS = "enabled, publicly_listed, public_name, public_code";
const BOOKING_COLUMNS =
  `${BASE_COLUMNS}, admin_whatsapp_phone, availability_enabled, bookings_enabled, my_bookings_enabled, cancellations_enabled, show_prices, min_booking_notice_minutes, min_cancel_notice_minutes, max_future_bookings, allow_new_players, whatsapp_courts_mode`;

async function ensureSettingsRow(service: SupabaseClient, clubId: number): Promise<SettingsRow> {
  const existing = await service.from("club_whatsapp_settings").select(BOOKING_COLUMNS).eq("club_id", clubId).maybeSingle();
  if (existing.error && /admin_whatsapp_phone|bookings_enabled|column/.test(existing.error.message)) {
    const fallback = await service.from("club_whatsapp_settings").select(BASE_COLUMNS).eq("club_id", clubId).maybeSingle();
    if (fallback.error) fail(fallback.error);
    if (fallback.data) return fallback.data as SettingsRow;
  } else if (existing.error) {
    fail(existing.error);
  } else if (existing.data) {
    return existing.data as SettingsRow;
  }

  for (let attempt = 0; attempt < 5; attempt++) {
    const created = await service
      .from("club_whatsapp_settings")
      .upsert(
        { club_id: clubId, public_code: generatePublicCode() },
        { onConflict: "club_id", ignoreDuplicates: true }
      )
      .select(BASE_COLUMNS);
    if (!created.error) {
      const row = Array.isArray(created.data) ? created.data[0] : null;
      if (row) return row as SettingsRow;
      const again = await service.from("club_whatsapp_settings").select(BASE_COLUMNS).eq("club_id", clubId).maybeSingle();
      if (again.error) fail(again.error);
      if (again.data) return again.data as SettingsRow;
    } else if (created.error.code !== "23505") {
      fail(created.error);
    }
  }
  throw new ClubWhatsAppSettingsError("No se pudo generar el código del complejo", 500);
}

async function loadClub(service: SupabaseClient, clubId: number) {
  const { data, error } = await service.from("clubs").select("name, city, province").eq("id", clubId).maybeSingle();
  if (error) fail(error);
  if (!data) throw new ClubWhatsAppSettingsError("No se encontró el complejo", 404);
  return data as { name: string; city: string | null; province: string | null };
}

async function loadCourts(service: SupabaseClient, clubId: number) {
  const { data, error } = await service.from("courts").select("id, name").eq("club_id", clubId).eq("is_active", true).order("name");
  if (error) fail(error);
  return (data ?? []).map((row) => ({ id: Number(row.id), name: String(row.name) }));
}

async function loadCourtIds(service: SupabaseClient, clubId: number): Promise<number[]> {
  const { data, error } = await service.from("club_whatsapp_courts").select("court_id").eq("club_id", clubId);
  if (error) {
    if (/club_whatsapp_courts|42P01|PGRST205/.test(error.message) || error.code === "42P01" || error.code === "PGRST205") return [];
    fail(error);
  }
  return (data ?? []).map((row) => Number(row.court_id));
}

function toView(
  club: { name: string; city: string | null; province: string | null },
  row: SettingsRow,
  courts: Array<{ id: number; name: string }>,
  courtIds: number[]
): ClubWhatsAppSettingsView {
  const name = effectiveClubName({ publicName: row.public_name, clubName: club.name });
  return {
    enabled: row.enabled,
    publiclyListed: row.publicly_listed,
    publicName: row.public_name,
    clubName: club.name,
    city: club.city,
    province: club.province,
    publicCode: row.public_code,
    prefilledMessage: clubLinkMessage(name, row.public_code),
    link: buildClubWhatsAppLink(whatsappCentralPhoneNumber(), name, row.public_code),
    adminWhatsappPhone: row.admin_whatsapp_phone ?? null,
    availabilityEnabled: row.availability_enabled !== false,
    bookingsEnabled: row.bookings_enabled === true,
    myBookingsEnabled: row.my_bookings_enabled !== false,
    cancellationsEnabled: row.cancellations_enabled === true,
    showPrices: row.show_prices !== false,
    minBookingNoticeMinutes: Number(row.min_booking_notice_minutes ?? 30),
    minCancelNoticeMinutes: Number(row.min_cancel_notice_minutes ?? 720),
    maxFutureBookings: row.max_future_bookings === undefined ? 3 : row.max_future_bookings,
    allowNewPlayers: row.allow_new_players !== false,
    courtsMode: row.whatsapp_courts_mode === "selected" ? "selected" : "all",
    courtIds,
    courts,
  };
}

export async function loadClubWhatsAppSettings(
  service: SupabaseClient,
  clubId: number
): Promise<ClubWhatsAppSettingsView> {
  const club = await loadClub(service, clubId);
  const row = await ensureSettingsRow(service, clubId);
  const courts = await loadCourts(service, clubId);
  const courtIds = row.whatsapp_courts_mode === "selected" ? await loadCourtIds(service, clubId) : [];
  return toView(club, row, courts, courtIds);
}

export async function saveClubWhatsAppSettings(
  service: SupabaseClient,
  clubId: number,
  input: ClubWhatsAppSettingsInput
): Promise<ClubWhatsAppSettingsView> {
  await ensureSettingsRow(service, clubId);
  const stamp = new Date().toISOString();

  const clubUpdate = await service
    .from("clubs")
    .update({ city: input.city, province: input.province, updated_at: stamp })
    .eq("id", clubId);
  if (clubUpdate.error) fail(clubUpdate.error);

  const settingsUpdate = await service
    .from("club_whatsapp_settings")
    .update({
      enabled: input.enabled,
      publicly_listed: input.publiclyListed,
      public_name: input.publicName,
      admin_whatsapp_phone: input.adminWhatsappPhone,
      availability_enabled: input.availabilityEnabled,
      bookings_enabled: input.bookingsEnabled,
      my_bookings_enabled: input.myBookingsEnabled,
      cancellations_enabled: input.cancellationsEnabled,
      show_prices: input.showPrices,
      min_booking_notice_minutes: input.minBookingNoticeMinutes,
      min_cancel_notice_minutes: input.minCancelNoticeMinutes,
      max_future_bookings: input.maxFutureBookings,
      allow_new_players: input.allowNewPlayers,
      whatsapp_courts_mode: input.courtsMode,
      updated_at: stamp,
    })
    .eq("club_id", clubId);
  if (settingsUpdate.error) fail(settingsUpdate.error);

  const cleared = await service.from("club_whatsapp_courts").delete().eq("club_id", clubId);
  if (cleared.error) fail(cleared.error);
  if (input.courtsMode === "selected" && input.courtIds.length) {
    const courts = await loadCourts(service, clubId);
    const allowed = new Set(courts.map((court) => court.id));
    const rows = input.courtIds.filter((id) => allowed.has(id)).map((courtId) => ({ club_id: clubId, court_id: courtId }));
    if (!rows.length) throw new ClubWhatsAppSettingsError("Elegí canchas de este complejo", 400);
    const inserted = await service.from("club_whatsapp_courts").insert(rows);
    if (inserted.error) fail(inserted.error);
  }

  return loadClubWhatsAppSettings(service, clubId);
}
