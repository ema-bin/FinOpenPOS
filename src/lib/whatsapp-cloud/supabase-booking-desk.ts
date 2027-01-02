import type { SupabaseClient } from "@supabase/supabase-js";
import { isCourtReservationsEnabledServer } from "@/lib/court-reservations-flag";
import {
  COURT_PLAYER_SPOTS,
  durationMinutes,
  priceForSlot,
  type AvailabilityResult,
  type AvailabilitySlot,
  type PriceRule,
} from "@/lib/court-availability";
import { blocksForCourtSlot, type OccupancySession } from "@/lib/class-occupancy";
import { clubLocalClock, freeSlotsStart, publishedFreeSlots, type FreeSlotInput } from "@/lib/free-slots-message";
import { listTournamentOccupancy } from "@/lib/tournament-court-occupancy";
import { phoneMatchKey } from "@/lib/whatsapp-cloud/phone";
import { recordPlayerBookingAudit } from "@/lib/player-accounts/audit";
import { linkedAccountForPlayer } from "@/lib/player-accounts/booking";
import { notifyBookingCancelled, notifyBookingReserved } from "@/lib/push/booking-events";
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

function missingOccupancyColumn(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return error.code === "42703" || error.code === "PGRST204" || /occupancy_(start|end)_time/i.test(error.message ?? "");
}

function missingRelation(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return error.code === "42P01" || error.code === "PGRST205" || /does not exist|schema cache/i.test(error.message ?? "");
}

async function loadClubRow(service: SupabaseClient, clubId: number) {
  const full = await service
    .from("clubs")
    .select(
      "id, name, timezone, reservation_contact, is_active, module_reservations, open_time, close_time, overnight_slot, occupancy_start_time, occupancy_end_time"
    )
    .eq("id", clubId)
    .maybeSingle();
  if (!full.error || !missingOccupancyColumn(full.error)) return full;
  return service
    .from("clubs")
    .select("id, name, timezone, reservation_contact, is_active, module_reservations, open_time, close_time, overnight_slot")
    .eq("id", clubId)
    .maybeSingle();
}

async function loadSettings(service: SupabaseClient, clubId: number): Promise<ClubBookingSettings | null> {
  const club = await loadClubRow(service, clubId);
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
    openTime: clock(club.data.open_time) || "10:00",
    closeTime: clock(club.data.close_time) || "01:00",
    overnight: club.data.overnight_slot ?? true,
    occupancyStart: clock("occupancy_start_time" in club.data ? club.data.occupancy_start_time : null) || clock(club.data.open_time) || "10:00",
    occupancyEnd: clock("occupancy_end_time" in club.data ? club.data.occupancy_end_time : null) || clock(club.data.close_time) || "01:00",
  };
}

type PublishedSlot = FreeSlotInput & {
  id: number;
  courtName: string;
  date: string;
};

async function loadClassOccupancy(service: SupabaseClient, clubId: number, date: string): Promise<OccupancySession[]> {
  const classes = await service
    .from("class_sessions")
    .select("id, court_id, start_time, end_time, status")
    .eq("club_id", clubId)
    .eq("session_date", date)
    .eq("status", "scheduled");
  if (classes.error) {
    if (missingRelation(classes.error)) return [];
    throw new Error(classes.error.message);
  }
  return (classes.data ?? []).flatMap((row) => {
    if (row.court_id == null || !row.start_time || !row.end_time) return [];
    return [{
      id: Number(row.id),
      courtId: Number(row.court_id),
      startTime: clock(row.start_time),
      endTime: clock(row.end_time),
      status: "scheduled",
      label: "Clase",
    }];
  });
}

async function loadDay(service: SupabaseClient, clubId: number, date: string) {
  const [slots, courts, pricing, classSessions, tournamentSessions] = await Promise.all([
    service
      .from("court_slots")
      .select("id, court_id, slot_date, start_time, end_time, reservation_status, reservation_source, was_played, court:court_id ( name )")
      .eq("club_id", clubId)
      .eq("slot_date", date),
    service.from("courts").select("id, name").eq("club_id", clubId).eq("is_active", true).order("id", { ascending: true }),
    service
      .from("court_pricing")
      .select("court_id, start_time, end_time, price_per_player, valid_from, valid_until")
      .eq("club_id", clubId),
    loadClassOccupancy(service, clubId, date),
    listTournamentOccupancy(service, date, clubId),
  ]);

  if (slots.error) throw new Error(slots.error.message);
  if (courts.error) throw new Error(courts.error.message);
  if (pricing.error) throw new Error(pricing.error.message);

  const calendar: PublishedSlot[] = (slots.data ?? []).map((row) => {
    const court = Array.isArray(row.court) ? row.court[0] : row.court;
    const source = row.reservation_source === "manual" || row.reservation_source === "fixed" ? row.reservation_source : null;
    const slot = {
      court_id: Number(row.court_id),
      start_time: clock(row.start_time),
      end_time: clock(row.end_time),
      was_played: Boolean(row.was_played),
      reservation_status: row.reservation_status === "reserved" ? "reserved" as const : "free" as const,
      reservation_source: source,
      class_block: null,
      tournament_block: null,
    };
    return {
      ...slot,
      ...blocksForCourtSlot(slot, classSessions, tournamentSessions),
      id: Number(row.id),
      courtName: court?.name ? String(court.name) : "Cancha",
      date: day(row.slot_date),
    };
  });

  const prices: PriceRule[] = (pricing.data ?? []).map((row) => ({
    courtId: Number(row.court_id),
    startTime: clock(row.start_time),
    endTime: clock(row.end_time),
    pricePerPlayer: Number(row.price_per_player),
    validFrom: row.valid_from ? day(row.valid_from) : "1970-01-01",
    validUntil: row.valid_until ? day(row.valid_until) : null,
  }));

  return {
    calendar,
    courts: (courts.data ?? []).map((row) => ({ id: Number(row.id), name: String(row.name) })),
    prices,
  };
}

function clubStart(settings: ClubBookingSettings, now: Date) {
  const clockNow = clubLocalClock(now, settings.timeZone);
  return freeSlotsStart({
    date: clockNow.date,
    hour: clockNow.hour,
    minute: clockNow.minute,
    openTime: settings.openTime,
    closeTime: settings.closeTime,
    overnight: settings.overnight,
  });
}

function publishedAvailability(input: {
  clubId: number;
  date: string;
  now: Date;
  settings: ClubBookingSettings;
  calendar: PublishedSlot[];
  courts: Array<{ id: number; name: string }>;
  prices: PriceRule[];
  courtId?: number | null;
  offset?: number;
  limit?: number;
}): AvailabilityResult {
  const offset = Math.max(0, input.offset ?? 0);
  const limit = Math.max(1, input.limit ?? 50);
  const empty = (status: AvailabilityResult["status"]): AvailabilityResult => ({
    status,
    clubId: input.clubId,
    date: input.date,
    slots: [],
    page: { offset, limit, total: 0 },
  });
  if (input.calendar.length === 0) return empty("SCHEDULE_NOT_GENERATED");

  const start = clubStart(input.settings, input.now);
  const fromOrder = input.date === start.date ? start.fromOrder : input.date < start.date ? Number.POSITIVE_INFINITY : undefined;
  const published = publishedFreeSlots({
    slots: input.calendar,
    courts: input.courts,
    openTime: input.settings.openTime,
    window: { start: input.settings.occupancyStart, end: input.settings.occupancyEnd },
    fromOrder,
  }).filter((slot) => input.courtId == null || slot.court_id === input.courtId);

  if (published.length === 0) return empty("FULLY_BOOKED");

  const slots: AvailabilitySlot[] = published.map((slot) => {
    const price = priceForSlot(input.prices, slot.court_id, slot.date, slot.start_time);
    return {
      id: slot.id,
      clubId: input.clubId,
      courtId: slot.court_id,
      courtName: slot.courtName,
      date: slot.date,
      startTime: slot.start_time.slice(0, 5),
      endTime: slot.end_time.slice(0, 5),
      durationMinutes: durationMinutes(slot.start_time, slot.end_time),
      pricePerPlayer: price,
      priceTotal: price == null ? null : price * COURT_PLAYER_SPOTS,
      currency: "ARS",
    };
  });

  return {
    status: "AVAILABLE",
    clubId: input.clubId,
    date: input.date,
    slots: slots.slice(offset, offset + limit),
    page: { offset, limit, total: slots.length },
  };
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
      return publishedAvailability({
        clubId: input.clubId,
        date: input.date,
        now: input.now,
        settings,
        calendar: dayData.calendar,
        courts: dayData.courts,
        prices: dayData.prices,
        courtId: input.courtId,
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
        now: new Date(),
        limit: 500,
      });
      return result.slots.find((slot) => slot.id === slotId) ?? null;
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
      const row = (data ?? {}) as {
        duplicate?: boolean;
        slot_id?: number;
        player_id?: number;
        court_id?: number;
        slot_date?: string;
        start_time?: string;
        end_time?: string;
      };
      const playerId = Number(row.player_id);
      await recordPlayerBookingAudit({
        userId: await linkedAccountForPlayer(input.clubId, playerId),
        clubId: input.clubId,
        playerId,
        action: "booking_reserved",
        slotId: Number(row.slot_id),
        date: String(row.slot_date ?? ""),
        startTime: String(row.start_time ?? input.expectedStart),
        endTime: String(row.end_time ?? input.expectedEnd),
        courtId: row.court_id == null ? null : Number(row.court_id),
        channel: "whatsapp",
        duplicate: Boolean(row.duplicate),
      });
      await notifyBookingReserved({
        clubId: input.clubId,
        playerId,
        slotId: Number(row.slot_id),
        date: String(row.slot_date ?? ""),
        startTime: String(row.start_time ?? input.expectedStart),
        duplicate: Boolean(row.duplicate),
      });
      return {
        ok: true,
        duplicate: Boolean(row.duplicate),
        slotId: Number(row.slot_id),
        playerId,
      };
    },

    async cancel(input): Promise<CancelBookingResult> {
      const settings = await loadSettings(service, input.clubId);
      if (!settings?.cancellationsEnabled) return { ok: false, code: "not_allowed" };
      const { data: slot } = await service
        .from("court_slots")
        .select("id, slot_date, start_time, end_time, court_id, court:court_id(name)")
        .eq("club_id", input.clubId)
        .eq("id", input.slotId)
        .maybeSingle();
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
      const court = Array.isArray(slot?.court) ? slot?.court[0] : slot?.court;
      await recordPlayerBookingAudit({
        userId: await linkedAccountForPlayer(input.clubId, input.playerId),
        clubId: input.clubId,
        playerId: input.playerId,
        action: "booking_cancelled",
        slotId: input.slotId,
        date: String(slot?.slot_date ?? ""),
        startTime: String(slot?.start_time ?? ""),
        endTime: String(slot?.end_time ?? ""),
        courtId: slot?.court_id == null ? null : Number(slot.court_id),
        courtName: court?.name ? String(court.name) : null,
        channel: "whatsapp",
      });
      await notifyBookingCancelled({
        clubId: input.clubId,
        playerId: input.playerId,
        slotId: input.slotId,
        date: String(slot?.slot_date ?? ""),
        startTime: String(slot?.start_time ?? ""),
        courtName: court?.name ? String(court.name) : null,
      });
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
