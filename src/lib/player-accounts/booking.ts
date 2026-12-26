import { createServiceClient } from "@/lib/supabase/service";
import { loadEffectivePlan } from "@/lib/clubs/effective-plan";
import { readOnlyBlock } from "@/lib/clubs/plan-limits";
import { isCourtReservationsEnabledServer } from "@/lib/court-reservations-flag";
import { getCurrentPlayerForClub } from "./current-player";
import { loadClubAccountContext } from "./club-settings";
import { onlineBookingEnabled } from "./flags";
import { PlayerAccountError } from "./types";
import { bookingPublicMessage } from "./booking-messages";

export { bookingPublicMessage };

async function clubBookingRules(clubId: number) {
  const service = createServiceClient();
  const { data, error } = await service
    .from("club_whatsapp_settings")
    .select("min_booking_notice_minutes, max_future_bookings")
    .eq("club_id", clubId)
    .maybeSingle();
  if (error || !data) {
    return { minNotice: 30, maxFuture: 3 as number | null };
  }
  return {
    minNotice: Number.isFinite(Number(data.min_booking_notice_minutes)) ? Number(data.min_booking_notice_minutes) : 30,
    maxFuture: data.max_future_bookings == null ? null : Number(data.max_future_bookings),
  };
}

export async function clubOnlineBookingState(slug: string) {
  const club = await loadClubAccountContext(slug);
  const service = createServiceClient();
  const { data: clubRow } = await service.from("clubs").select("module_reservations").eq("id", club.clubId).maybeSingle();
  const enabled =
    onlineBookingEnabled(club.slug, club.settings) &&
    isCourtReservationsEnabledServer() &&
    clubRow?.module_reservations !== false;
  return { ...club, onlineBooking: enabled };
}

export async function confirmPlayerBooking(input: {
  userId: string;
  slug: string;
  slotId: number;
  startTime: string;
  endTime: string;
  pricePerPlayer?: number | null;
  confirmationKey: string;
}) {
  const club = await clubOnlineBookingState(input.slug);
  if (!club.onlineBooking) throw new PlayerAccountError("Este complejo todavía no acepta reservas online.", 403, "booking_disabled");

  const player = await getCurrentPlayerForClub(input.userId, club.clubId);
  if (!player) throw new PlayerAccountError("Primero tenés que vincular tu ficha en este complejo.", 409, "not_linked");

  const service = createServiceClient();
  const plan = await loadEffectivePlan(service, club.clubId);
  const locked = readOnlyBlock(plan);
  if (locked) throw new PlayerAccountError("Este complejo no puede tomar reservas ahora.", 403, "plan_locked");

  const rules = await clubBookingRules(club.clubId);
  const { data, error } = await service.rpc("player_confirm_court_reservation", {
    p_confirmation_key: input.confirmationKey,
    p_user_id: input.userId,
    p_club_id: club.clubId,
    p_slot_id: input.slotId,
    p_player_id: player.playerId,
    p_expected_start: input.startTime.length === 5 ? `${input.startTime}:00` : input.startTime,
    p_expected_end: input.endTime.length === 5 ? `${input.endTime}:00` : input.endTime,
    p_expected_price: input.pricePerPlayer ?? null,
    p_max_future: rules.maxFuture,
    p_min_notice_minutes: rules.minNotice,
  });
  if (error) {
    const raw = error.message ?? "";
    if (error.code === "42883" || /player_confirm_court_reservation|schema cache/i.test(raw)) {
      throw new PlayerAccountError("Falta aplicar el script de reservas online.", 503, "schema_missing");
    }
    const marker = raw.indexOf("RESERVATION:");
    const code = marker >= 0 ? raw.slice(marker + "RESERVATION:".length).split("\n")[0].trim() : "";
    throw new PlayerAccountError(bookingPublicMessage(code || raw), 409, code || "booking_failed");
  }
  return data as { ok: boolean; duplicate: boolean; slot_id: number; player_id: number };
}

export async function listPlayerBookings(userId: string) {
  const service = createServiceClient();
  const { data: links, error } = await service
    .from("player_account_links")
    .select("player_id, club_id")
    .eq("user_id", userId)
    .eq("status", "ACTIVE");
  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") {
      throw new PlayerAccountError("Falta aplicar el script de cuentas de jugadores.", 503, "schema_missing");
    }
    throw new PlayerAccountError("No pudimos leer tus turnos.", 500, "bookings_read_failed");
  }

  const bookings = [];
  for (const link of links ?? []) {
    const { data: club } = await service.from("clubs").select("timezone").eq("id", link.club_id).maybeSingle();
    const timeZone = club?.timezone || "America/Argentina/Buenos_Aires";
    const today = new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date());
    const { data: slots, error: slotsError } = await service
      .from("court_slots")
      .select("id, slot_date, start_time, end_time, reservation_channel, court:court_id(name)")
      .eq("club_id", link.club_id)
      .eq("reserved_player_id", link.player_id)
      .eq("reservation_status", "reserved")
      .gte("slot_date", today)
      .order("slot_date", { ascending: true })
      .limit(40);
    if (slotsError) throw new PlayerAccountError("No pudimos leer tus turnos.", 500, "bookings_read_failed");
    const { data: page } = await service.from("club_public_pages").select("slug, public_name").eq("club_id", link.club_id).maybeSingle();
    for (const slot of slots ?? []) {
      const court = Array.isArray(slot.court) ? slot.court[0] : slot.court;
      bookings.push({
        slotId: Number(slot.id),
        date: String(slot.slot_date).slice(0, 10),
        startTime: String(slot.start_time).slice(0, 5),
        endTime: String(slot.end_time).slice(0, 5),
        courtName: court?.name ?? "Cancha",
        clubName: page?.public_name ?? "Complejo",
        clubSlug: page?.slug ?? null,
        channel: slot.reservation_channel,
      });
    }
  }
  return bookings.sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`));
}
