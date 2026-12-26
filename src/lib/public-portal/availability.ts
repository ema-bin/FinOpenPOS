import type { SupabaseClient } from "@supabase/supabase-js";
import { isIsoDate } from "@/lib/class-time";
import { blocksForCourtSlot, type OccupancySession } from "@/lib/class-occupancy";
import type { PriceRule } from "@/lib/court-availability";
import { listTournamentOccupancy } from "@/lib/tournament-court-occupancy";
import { addDaysIso } from "@/lib/public-portal/dates";
import { evaluatePublicAvailability, type PublicCalendarSlot } from "@/lib/public-portal/evaluate";
import { loadPublicClubProfile } from "@/lib/public-portal/store";
import { dayAvailabilityLevel, type PublicAvailabilityDaySummary } from "@/lib/public-portal/summary";
import type { PublicAvailabilityResult, PublicClubProfile } from "@/lib/public-portal/types";

function clock(value: unknown): string {
  return String(value ?? "").slice(0, 5);
}

function missingRelation(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return error.code === "42P01" || error.code === "PGRST205" || /does not exist|schema cache/i.test(error.message ?? "");
}

type ClubHours = {
  openTime: string;
  closeTime: string;
  overnight: boolean;
  occupancyStart: string;
  occupancyEnd: string;
};

type SlotRow = {
  id: number;
  court_id: number;
  slot_date: string;
  start_time: string;
  end_time: string;
  reservation_status: string | null;
  reservation_source: string | null;
  was_played: boolean | null;
  court: { name?: string } | { name?: string }[] | null;
};

async function loadClassOccupancy(
  service: SupabaseClient,
  clubId: number,
  from: string,
  to = from
): Promise<Array<OccupancySession & { date: string }>> {
  const classes = await service
    .from("class_sessions")
    .select("id, court_id, start_time, end_time, status, session_date")
    .eq("club_id", clubId)
    .gte("session_date", from)
    .lte("session_date", to)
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
      date: String(row.session_date).slice(0, 10),
    }];
  });
}

async function loadPrices(service: SupabaseClient, clubId: number): Promise<PriceRule[]> {
  const { data, error } = await service
    .from("court_pricing")
    .select("court_id, start_time, end_time, price_per_player, valid_from, valid_until")
    .eq("club_id", clubId);
  if (error) {
    if (missingRelation(error) || error.code === "42703") return [];
    throw new Error(error.message);
  }
  return (data ?? []).map((row) => ({
    courtId: Number(row.court_id),
    startTime: clock(row.start_time),
    endTime: clock(row.end_time),
    pricePerPlayer: Number(row.price_per_player),
    validFrom: String(row.valid_from).slice(0, 10),
    validUntil: row.valid_until ? String(row.valid_until).slice(0, 10) : null,
  }));
}

function pricesForDate(prices: PriceRule[], date: string): PriceRule[] {
  return prices.filter((rule) => rule.validFrom <= date && (rule.validUntil == null || rule.validUntil > date));
}

async function loadClubHours(service: SupabaseClient, clubId: number): Promise<ClubHours> {
  const club = await service
    .from("clubs")
    .select("open_time, close_time, overnight_slot, occupancy_start_time, occupancy_end_time")
    .eq("id", clubId)
    .maybeSingle();
  if (club.error || !club.data) throw new Error(club.error?.message ?? "No se pudo leer el complejo");
  const openTime = clock(club.data.open_time) || "10:00";
  const closeTime = clock(club.data.close_time) || "01:00";
  return {
    openTime,
    closeTime,
    overnight: club.data.overnight_slot ?? true,
    occupancyStart: clock(club.data.occupancy_start_time) || openTime,
    occupancyEnd: clock(club.data.occupancy_end_time) || closeTime,
  };
}

function emptyAvailability(
  profile: PublicClubProfile | null,
  date: string,
  now: Date
): PublicAvailabilityResult {
  return {
    status: "ERROR",
    slug: profile?.slug ?? "",
    clubName: profile?.name ?? "",
    date,
    timeZone: profile?.timeZone ?? "America/Argentina/Buenos_Aires",
    updatedAt: now.toISOString(),
    showPrices: profile?.showPrices ?? false,
    showOccupied: profile?.showOccupied ?? false,
    whatsappRequestsEnabled: Boolean(profile?.publicWhatsapp),
    contactPhone: profile?.publicWhatsapp ?? null,
    whatsappMessagePrefix: profile?.whatsappMessagePrefix ?? null,
    infoMessage: profile?.infoMessage ?? null,
    courts: profile?.courts ?? [],
    slots: [],
  };
}

function buildCalendar(
  profile: PublicClubProfile,
  rows: SlotRow[],
  classSessions: OccupancySession[],
  tournamentSessions: OccupancySession[]
): PublicCalendarSlot[] {
  const eligible = new Set(profile.courts.map((court) => court.id));
  const publicCourtNames = new Map(profile.courts.map((court) => [court.id, court.name]));
  return rows.flatMap((row) => {
    const courtId = Number(row.court_id);
    if (!eligible.has(courtId)) return [];
    const court = Array.isArray(row.court) ? row.court[0] : row.court;
    const source: "manual" | "fixed" | null =
      row.reservation_source === "manual" || row.reservation_source === "fixed" ? row.reservation_source : null;
    const slot = {
      id: Number(row.id),
      court_id: courtId,
      start_time: clock(row.start_time),
      end_time: clock(row.end_time),
      was_played: Boolean(row.was_played),
      reservation_status: row.reservation_status === "reserved" ? "reserved" as const : "free" as const,
      reservation_source: source,
      class_block: null,
      tournament_block: null,
    };
    return [{
      ...slot,
      ...blocksForCourtSlot(slot, classSessions, tournamentSessions),
      courtName: publicCourtNames.get(courtId) || (court?.name ? String(court.name) : "Cancha"),
    }];
  });
}

function evaluateDay(input: {
  profile: PublicClubProfile;
  hours: ClubHours;
  date: string;
  now: Date;
  courtId?: number | null;
  calendar: PublicCalendarSlot[];
  prices: PriceRule[];
}): PublicAvailabilityResult {
  const evaluated = evaluatePublicAvailability({
    date: input.date,
    now: input.now,
    timeZone: input.profile.timeZone,
    openTime: input.hours.openTime,
    closeTime: input.hours.closeTime,
    overnight: input.hours.overnight,
    occupancyStart: input.hours.occupancyStart,
    occupancyEnd: input.hours.occupancyEnd,
    closedDates: [],
    courts: input.profile.courts,
    calendar: input.calendar,
    courtId: input.courtId,
    showPrices: input.profile.showPrices,
    prices: input.prices,
  });

  const visibleSlots = input.profile.showOccupied
    ? evaluated.slots
    : evaluated.slots.filter((slot) => slot.state === "available");

  return {
    status: evaluated.status,
    slug: input.profile.slug,
    clubName: input.profile.name,
    date: input.date,
    timeZone: input.profile.timeZone,
    updatedAt: input.now.toISOString(),
    showPrices: input.profile.showPrices,
    showOccupied: input.profile.showOccupied,
    whatsappRequestsEnabled: Boolean(input.profile.publicWhatsapp),
    contactPhone: input.profile.publicWhatsapp,
    whatsappMessagePrefix: input.profile.whatsappMessagePrefix,
    infoMessage: input.profile.infoMessage,
    courts: input.profile.courts,
    slots: visibleSlots,
  };
}

async function loadSlots(
  service: SupabaseClient,
  clubId: number,
  from: string,
  to = from
): Promise<SlotRow[]> {
  const slots = await service
    .from("court_slots")
    .select("id, court_id, slot_date, start_time, end_time, reservation_status, reservation_source, was_played, court:court_id ( name )")
    .eq("club_id", clubId)
    .gte("slot_date", from)
    .lte("slot_date", to);
  if (slots.error) throw new Error(slots.error.message);
  return (slots.data ?? []) as SlotRow[];
}

export async function getPublicClubAvailability(
  service: SupabaseClient,
  input: { clubId: number; date: string; courtId?: number | null; now?: Date }
): Promise<PublicAvailabilityResult> {
  const now = input.now ?? new Date();
  const profile = await loadPublicClubProfile(service, input.clubId);
  if (!profile || !profile.availabilityEnabled) {
    return emptyAvailability(profile, input.date, now);
  }

  if (!isIsoDate(input.date)) {
    return emptyAvailability(profile, input.date, now);
  }

  const [hours, slots, classSessions, tournamentSessions, prices] = await Promise.all([
    loadClubHours(service, input.clubId),
    loadSlots(service, input.clubId, input.date),
    loadClassOccupancy(service, input.clubId, input.date),
    listTournamentOccupancy(service, input.date, input.clubId),
    profile.showPrices ? loadPrices(service, input.clubId) : Promise.resolve([]),
  ]);

  return evaluateDay({
    profile,
    hours,
    date: input.date,
    now,
    courtId: input.courtId,
    calendar: buildCalendar(profile, slots, classSessions, tournamentSessions),
    prices: pricesForDate(prices, input.date),
  });
}

export async function getPublicAvailabilitySummary(
  service: SupabaseClient,
  input: { clubId: number; from: string; to: string; courtId?: number | null; now?: Date }
): Promise<PublicAvailabilityDaySummary[]> {
  const now = input.now ?? new Date();
  const profile = await loadPublicClubProfile(service, input.clubId);
  if (!profile || !profile.availabilityEnabled) return [];

  const [hours, slots, classSessions, prices] = await Promise.all([
    loadClubHours(service, input.clubId),
    loadSlots(service, input.clubId, input.from, input.to),
    loadClassOccupancy(service, input.clubId, input.from, input.to),
    profile.showPrices ? loadPrices(service, input.clubId) : Promise.resolve([]),
  ]);

  const slotsByDate = new Map<string, SlotRow[]>();
  for (const row of slots) {
    const date = String(row.slot_date).slice(0, 10);
    slotsByDate.set(date, [...(slotsByDate.get(date) ?? []), row]);
  }
  const classesByDate = new Map<string, OccupancySession[]>();
  for (const session of classSessions) {
    classesByDate.set(session.date, [...(classesByDate.get(session.date) ?? []), session]);
  }

  const days: PublicAvailabilityDaySummary[] = [];
  for (let date = input.from; date <= input.to; date = addDaysIso(date, 1)) {
    const tournamentSessions = await listTournamentOccupancy(service, date, input.clubId);
    const availability = evaluateDay({
      profile,
      hours,
      date,
      now,
      courtId: input.courtId,
      calendar: buildCalendar(
        profile,
        slotsByDate.get(date) ?? [],
        classesByDate.get(date) ?? [],
        tournamentSessions
      ),
      prices: pricesForDate(prices, date),
    });
    const availableSlots = availability.slots.filter((slot) => slot.state === "available").length;
    days.push({
      date,
      availableSlots,
      status: availability.status,
      level: dayAvailabilityLevel(availability.status, availableSlots),
    });
  }
  return days;
}
