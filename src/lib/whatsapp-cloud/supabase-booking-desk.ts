import type { SupabaseClient } from "@supabase/supabase-js";
import { isCourtReservationsEnabledServer } from "@/lib/court-reservations-flag";
import {
  queryAvailability,
  type CalendarSlot,
  type FixedHold,
  type OccupancyBlock,
  type PriceRule,
} from "@/lib/court-availability";
import { phoneMatchKey } from "@/lib/whatsapp-cloud/phone";
import type {
  BookingDesk,
  CancelBookingResult,
  ClubBookingSettings,
  ConfirmBookingInput,
  ConfirmBookingResult,
  PlayerBooking,
} from "@/lib/whatsapp-cloud/booking-desk";

function clock(value: unknown): string {
  return String(value ?? "").slice(0, 5);
}

function day(value: unknown): string {
  return String(value ?? "").slice(0, 10);
}

function rpcCode(message: string): string {
  const marker = "RESERVATION:";
  const index = message.indexOf(marker);
  return index >= 0 ? message.slice(index + marker.length).split("\n")[0].trim() : message;
}

async function loadSettings(service: SupabaseClient, clubId: number): Promise<ClubBookingSettings | null> {
  const club = await service
    .from("clubs")
    .select("id, name, timezone, reservation_contact, is_active, module_reservations")
    .eq("id", clubId)
    .maybeSingle();
  if (club.error || !club.data || club.data.is_active === false) return null;

  const settings = await service
    .from("club_whatsapp_settings")
    .select(
      "enabled, public_name, admin_whatsapp_phone, availability_enabled, bookings_enabled, my_bookings_enabled, cancellations_enabled, show_prices, min_booking_notice_minutes, min_cancel_notice_minutes, max_future_bookings, allow_new_players, whatsapp_courts_mode"
    )
    .eq("club_id", clubId)
    .maybeSingle();
  if (settings.error || !settings.data || settings.data.enabled !== true) return null;

  const mode = settings.data.whatsapp_courts_mode === "selected" ? "selected" : "all";
  let enabledCourtIds: number[] | null = null;
  if (mode === "selected") {
    const courts = await service.from("club_whatsapp_courts").select("court_id").eq("club_id", clubId);
    if (courts.error) throw new Error(courts.error.message);
    enabledCourtIds = (courts.data ?? []).map((row) => Number(row.court_id));
  }

  const reservationsOn = club.data.module_reservations !== false && isCourtReservationsEnabledServer();
  return {
    clubId,
    enabled: true,
    availabilityEnabled: settings.data.availability_enabled !== false && reservationsOn,
    bookingsEnabled: settings.data.bookings_enabled === true && reservationsOn,
    myBookingsEnabled: settings.data.my_bookings_enabled !== false && reservationsOn,
    cancellationsEnabled: settings.data.cancellations_enabled === true && reservationsOn,
    showPrices: settings.data.show_prices !== false,
    minBookingNoticeMinutes: Number(settings.data.min_booking_notice_minutes ?? 30),
    minCancelNoticeMinutes: Number(settings.data.min_cancel_notice_minutes ?? 720),
    maxFutureBookings: settings.data.max_future_bookings == null ? null : Number(settings.data.max_future_bookings),
    allowNewPlayers: settings.data.allow_new_players !== false,
    enabledCourtIds,
    adminWhatsappPhone: settings.data.admin_whatsapp_phone ? String(settings.data.admin_whatsapp_phone) : null,
    reservationContact: club.data.reservation_contact ? String(club.data.reservation_contact) : null,
    timeZone: String(club.data.timezone || "America/Argentina/Buenos_Aires"),
    publicName: String(settings.data.public_name || club.data.name),
  };
}

async function loadDay(service: SupabaseClient, clubId: number, date: string) {
  const [slots, classes, matches, pricing, fixed, exceptions] = await Promise.all([
    service
      .from("court_slots")
      .select(
        "id, court_id, slot_date, start_time, end_time, reservation_status, was_played, player1_id, player2_id, player3_id, player4_id, player1_payment_method_id, player2_payment_method_id, player3_payment_method_id, player4_payment_method_id, court:court_id ( name, is_active )"
      )
      .eq("club_id", clubId)
      .eq("slot_date", date),
    service
      .from("class_sessions")
      .select("court_id, start_time, end_time, status")
      .eq("club_id", clubId)
      .eq("session_date", date)
      .eq("status", "scheduled"),
    service
      .from("tournament_matches")
      .select("court_id, start_time, end_time, status, tournament:tournament_id ( status )")
      .eq("club_id", clubId)
      .eq("match_date", date),
    service
      .from("court_pricing")
      .select("court_id, start_time, end_time, price_per_player, valid_from, valid_until")
      .eq("club_id", clubId),
    service
      .from("court_fixed_bookings")
      .select("id, court_id, weekday, start_time, end_time, valid_from, valid_until, is_active, suspended_from, suspended_until")
      .eq("club_id", clubId)
      .eq("is_active", true),
    service.from("court_fixed_booking_exceptions").select("fixed_booking_id, slot_date"),
  ]);

  for (const result of [slots, classes, matches, pricing, fixed, exceptions]) {
    if (result.error) throw new Error(result.error.message);
  }

  const calendar: CalendarSlot[] = (slots.data ?? []).map((row) => {
    const court = Array.isArray(row.court) ? row.court[0] : row.court;
    const record =
      row.player1_id != null ||
      row.player2_id != null ||
      row.player3_id != null ||
      row.player4_id != null ||
      row.player1_payment_method_id != null ||
      row.player2_payment_method_id != null ||
      row.player3_payment_method_id != null ||
      row.player4_payment_method_id != null;
    return {
      id: Number(row.id),
      courtId: Number(row.court_id),
      courtName: court?.name ? String(court.name) : "Cancha",
      courtActive: court?.is_active !== false,
      date: day(row.slot_date),
      startTime: clock(row.start_time),
      endTime: clock(row.end_time),
      reservationStatus: row.reservation_status === "reserved" ? "reserved" : "free",
      wasPlayed: Boolean(row.was_played),
      hasOperationalRecord: record,
    };
  });

  const blocks: OccupancyBlock[] = [];
  for (const row of classes.data ?? []) {
    if (row.court_id == null || !row.start_time || !row.end_time) continue;
    blocks.push({ courtId: Number(row.court_id), startTime: clock(row.start_time), endTime: clock(row.end_time) });
  }
  for (const row of matches.data ?? []) {
    const tournament = Array.isArray(row.tournament) ? row.tournament[0] : row.tournament;
    if (row.status === "cancelled" || tournament?.status === "cancelled") continue;
    if (row.court_id == null || !row.start_time || !row.end_time) continue;
    blocks.push({ courtId: Number(row.court_id), startTime: clock(row.start_time), endTime: clock(row.end_time) });
  }

  const exceptionDates = new Map<number, string[]>();
  for (const row of exceptions.data ?? []) {
    const id = Number(row.fixed_booking_id);
    const list = exceptionDates.get(id) ?? [];
    list.push(day(row.slot_date));
    exceptionDates.set(id, list);
  }

  const fixedHolds: FixedHold[] = (fixed.data ?? []).map((row) => ({
    courtId: Number(row.court_id),
    weekday: Number(row.weekday),
    startTime: clock(row.start_time),
    endTime: clock(row.end_time),
    validFrom: day(row.valid_from),
    validUntil: row.valid_until ? day(row.valid_until) : null,
    suspendedFrom: row.suspended_from ? day(row.suspended_from) : null,
    suspendedUntil: row.suspended_until ? day(row.suspended_until) : null,
    exceptionDates: exceptionDates.get(Number(row.id)) ?? [],
  }));

  const prices: PriceRule[] = (pricing.data ?? []).map((row) => ({
    courtId: Number(row.court_id),
    startTime: clock(row.start_time),
    endTime: clock(row.end_time),
    pricePerPlayer: Number(row.price_per_player),
    validFrom: row.valid_from ? day(row.valid_from) : "1970-01-01",
    validUntil: row.valid_until ? day(row.valid_until) : null,
  }));

  return { calendar, blocks, fixedHolds, prices };
}

export function createSupabaseBookingDesk(service: SupabaseClient): BookingDesk {
  return {
    settings: (clubId) => loadSettings(service, clubId),

    async availability(input) {
      const settings = await loadSettings(service, input.clubId);
      if (!settings?.availabilityEnabled) {
        return {
          status: "NO_ELIGIBLE_SLOTS",
          clubId: input.clubId,
          date: input.date,
          slots: [],
          page: { offset: 0, limit: input.limit ?? 8, total: 0 },
        };
      }
      const dayData = await loadDay(service, input.clubId, input.date);
      return queryAvailability({
        clubId: input.clubId,
        date: input.date,
        now: input.now,
        timeZone: settings.timeZone,
        minNoticeMinutes: settings.minBookingNoticeMinutes,
        courtId: input.courtId,
        enabledCourtIds: settings.enabledCourtIds,
        closed: false,
        slots: dayData.calendar,
        blocks: dayData.blocks,
        fixedHolds: dayData.fixedHolds,
        prices: dayData.prices,
        offset: input.offset,
        limit: input.limit,
      });
    },

    async generatedDates(clubId, fromDate, limit) {
      const dates: string[] = [];
      let cursor = fromDate;
      for (let page = 0; page < 8 && dates.length < limit; page++) {
        const { data, error } = await service
          .from("court_slots")
          .select("slot_date")
          .eq("club_id", clubId)
          .gte("slot_date", cursor)
          .order("slot_date", { ascending: true })
          .limit(500);
        if (error) throw new Error(error.message);
        if (!data?.length) break;
        for (const row of data) {
          const date = day(row.slot_date);
          if (!dates.includes(date)) dates.push(date);
          if (dates.length >= limit) break;
        }
        const last = day(data[data.length - 1].slot_date);
        if (data.length < 500) break;
        cursor = last;
        if (dates[dates.length - 1] === last && dates.length < limit) {
          const [year, month, dayNum] = last.split("-").map(Number);
          const next = new Date(Date.UTC(year, month - 1, dayNum + 1));
          cursor = next.toISOString().slice(0, 10);
        }
      }
      return dates;
    },

    async slot(clubId, slotId) {
      const { data, error } = await service
        .from("court_slots")
        .select("slot_date")
        .eq("club_id", clubId)
        .eq("id", slotId)
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) return null;
      const result = await this.availability({
        clubId,
        date: day(data.slot_date),
        now: new Date(0),
        limit: 200,
      });
      const found = result.slots.find((slot) => slot.id === slotId);
      if (found) return found;
      const settings = await loadSettings(service, clubId);
      const dayData = await loadDay(service, clubId, day(data.slot_date));
      const raw = dayData.calendar.find((slot) => slot.id === slotId);
      if (!raw || !settings) return null;
      const fresh = queryAvailability({
        clubId,
        date: raw.date,
        now: new Date(0),
        timeZone: settings.timeZone,
        minNoticeMinutes: 0,
        enabledCourtIds: settings.enabledCourtIds,
        closed: false,
        slots: dayData.calendar,
        blocks: dayData.blocks,
        fixedHolds: dayData.fixedHolds,
        prices: dayData.prices,
        limit: 200,
      });
      return fresh.slots.find((slot) => slot.id === slotId) ?? null;
    },

    async listBookings(clubId, playerId, now) {
      const settings = await loadSettings(service, clubId);
      if (!settings) return [];
      const { data, error } = await service
        .from("court_slots")
        .select(
          "id, slot_date, start_time, end_time, reservation_source, reservation_channel, reserved_player_id, court:court_id ( name )"
        )
        .eq("club_id", clubId)
        .eq("reserved_player_id", playerId)
        .eq("reservation_status", "reserved")
        .order("slot_date", { ascending: true })
        .order("start_time", { ascending: true });
      if (error) throw new Error(error.message);
      return (data ?? [])
        .map((row) => {
          const court = Array.isArray(row.court) ? row.court[0] : row.court;
          return {
            slotId: Number(row.id),
            clubId,
            courtName: court?.name ? String(court.name) : "Cancha",
            date: day(row.slot_date),
            startTime: clock(row.start_time),
            endTime: clock(row.end_time),
            source: row.reservation_source === "fixed" ? "fixed" : row.reservation_source === "manual" ? "manual" : null,
            channel:
              row.reservation_channel === "whatsapp" ? "whatsapp" : row.reservation_channel === "admin" ? "admin" : null,
            responsiblePlayerId: row.reserved_player_id == null ? null : Number(row.reserved_player_id),
          } satisfies PlayerBooking;
        })
        .filter((booking) => booking.date >= now.toISOString().slice(0, 10) || booking.date >= new Date(now.getTime() - 36 * 3600_000).toISOString().slice(0, 10));
    },

    async confirm(input: ConfirmBookingInput): Promise<ConfirmBookingResult> {
      const settings = await loadSettings(service, input.clubId);
      if (!settings?.bookingsEnabled) return { ok: false, code: "unavailable" };
      const { data, error } = await service.rpc("whatsapp_confirm_court_reservation", {
        p_confirmation_key: input.confirmationKey,
        p_contact_id: input.contactId,
        p_club_id: input.clubId,
        p_slot_id: input.slotId,
        p_player_id: input.playerId,
        p_first_name: input.firstName,
        p_last_name: input.lastName,
        p_phone: input.phone,
        p_expected_start: input.expectedStart,
        p_expected_end: input.expectedEnd,
        p_expected_price: input.expectedPrice,
        p_max_future: settings.maxFutureBookings,
        p_min_notice_minutes: settings.minBookingNoticeMinutes,
        p_allow_new_players: settings.allowNewPlayers,
      });
      if (error) {
        const code = rpcCode(error.message);
        if (code === "TAKEN") return { ok: false, code: "taken" };
        if (code === "CHANGED") return { ok: false, code: "changed" };
        if (code === "LIMIT") return { ok: false, code: "limit" };
        if (code === "NOTICE") return { ok: false, code: "notice" };
        if (code === "PLAYER") return { ok: false, code: "player" };
        if (code === "NEW_PLAYERS_OFF") return { ok: false, code: "new_players_off" };
        return { ok: false, code: "unavailable" };
      }
      const row = (data ?? {}) as { duplicate?: boolean; slot_id?: number; player_id?: number };
      return {
        ok: true,
        duplicate: Boolean(row.duplicate),
        slotId: Number(row.slot_id),
        playerId: Number(row.player_id),
      };
    },

    async cancel(input): Promise<CancelBookingResult> {
      const settings = await loadSettings(service, input.clubId);
      if (!settings?.cancellationsEnabled) return { ok: false, code: "not_allowed" };
      const { error } = await service.rpc("whatsapp_cancel_court_reservation", {
        p_confirmation_key: input.confirmationKey,
        p_contact_id: input.contactId,
        p_club_id: input.clubId,
        p_slot_id: input.slotId,
        p_player_id: input.playerId,
        p_min_notice_minutes: settings.minCancelNoticeMinutes,
      });
      if (error) {
        const code = rpcCode(error.message);
        if (code === "LATE") return { ok: false, code: "late" };
        if (code === "HAS_RECORD") return { ok: false, code: "has_record" };
        if (code === "STARTED") return { ok: false, code: "started" };
        if (code === "NOT_ALLOWED") return { ok: false, code: "not_allowed" };
        return { ok: false, code: "missing" };
      }
      return { ok: true, duplicate: false };
    },

    async playerStatus(clubId, playerId) {
      const { data, error } = await service
        .from("players")
        .select("status")
        .eq("club_id", clubId)
        .eq("id", playerId)
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) return "missing";
      return data.status === "active" ? "active" : "inactive";
    },

    async phoneMatchCount(clubId, phoneKey) {
      const { data, error } = await service.from("players").select("id, phone, status").eq("club_id", clubId);
      if (error) throw new Error(error.message);
      return (data ?? []).filter((row) => phoneMatchKey(row.phone) === phoneKey).length;
    },
  };
}
