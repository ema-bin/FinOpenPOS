import type { SupabaseClient } from "@supabase/supabase-js";
import { isIsoDate } from "@/lib/class-time";
import { blocksForCourtSlot, type OccupancySession } from "@/lib/class-occupancy";
import type { PriceRule } from "@/lib/court-availability";
import { listTournamentOccupancy } from "@/lib/tournament-court-occupancy";
import { evaluatePublicAvailability, type PublicCalendarSlot } from "@/lib/public-portal/evaluate";
import { loadPublicClubProfile, loadPublicPageRow } from "@/lib/public-portal/store";
import type { PublicAvailabilityResult } from "@/lib/public-portal/types";

function clock(value: unknown): string {
  return String(value ?? "").slice(0, 5);
}

function missingRelation(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return error.code === "42P01" || error.code === "PGRST205" || /does not exist|schema cache/i.test(error.message ?? "");
}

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

async function loadPrices(service: SupabaseClient, clubId: number, date: string): Promise<PriceRule[]> {
  const { data, error } = await service
    .from("court_pricing")
    .select("court_id, start_time, end_time, price_per_player, valid_from, valid_until")
    .eq("club_id", clubId)
    .lte("valid_from", date)
    .or(`valid_until.is.null,valid_until.gt.${date}`);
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

export async function getPublicClubAvailability(
  service: SupabaseClient,
  input: { clubId: number; date: string; courtId?: number | null; now?: Date }
): Promise<PublicAvailabilityResult> {
  const now = input.now ?? new Date();
  const profile = await loadPublicClubProfile(service, input.clubId);
  const page = await loadPublicPageRow(service, input.clubId);
  if (!profile || !page.availability_enabled) {
    return {
      status: "ERROR",
      slug: profile?.slug ?? "",
      clubName: profile?.name ?? "",
      date: input.date,
      timeZone: profile?.timeZone ?? "America/Argentina/Buenos_Aires",
      updatedAt: now.toISOString(),
      showPrices: false,
      showOccupied: false,
      whatsappRequestsEnabled: false,
      contactPhone: null,
      whatsappMessagePrefix: null,
      infoMessage: null,
      courts: [],
      slots: [],
    };
  }

  if (!isIsoDate(input.date)) {
    return {
      status: "ERROR",
      slug: profile.slug,
      clubName: profile.name,
      date: input.date,
      timeZone: profile.timeZone,
      updatedAt: now.toISOString(),
      showPrices: profile.showPrices,
      showOccupied: profile.showOccupied,
      whatsappRequestsEnabled: profile.whatsappRequestsEnabled,
      contactPhone: profile.whatsappRequestsEnabled ? profile.publicWhatsapp : null,
      whatsappMessagePrefix: profile.whatsappMessagePrefix,
      infoMessage: profile.infoMessage,
      courts: profile.courts,
      slots: [],
    };
  }

  const club = await service
    .from("clubs")
    .select("open_time, close_time, overnight_slot, occupancy_start_time, occupancy_end_time")
    .eq("id", input.clubId)
    .maybeSingle();
  if (club.error || !club.data) throw new Error(club.error?.message ?? "No se pudo leer el complejo");

  const closed = await service.from("club_public_closed_dates").select("closed_date").eq("club_id", input.clubId);
  if (closed.error && !missingRelation(closed.error)) throw new Error(closed.error.message);

  const [slots, classSessions, tournamentSessions, prices] = await Promise.all([
    service
      .from("court_slots")
      .select("court_id, slot_date, start_time, end_time, reservation_status, reservation_source, was_played, court:court_id ( name )")
      .eq("club_id", input.clubId)
      .eq("slot_date", input.date),
    loadClassOccupancy(service, input.clubId, input.date),
    listTournamentOccupancy(service, input.date, input.clubId),
    profile.showPrices ? loadPrices(service, input.clubId, input.date) : Promise.resolve([]),
  ]);
  if (slots.error) throw new Error(slots.error.message);

  const eligible = new Set(profile.courts.map((court) => court.id));
  const calendar: PublicCalendarSlot[] = (slots.data ?? []).flatMap((row) => {
    const courtId = Number(row.court_id);
    if (!eligible.has(courtId)) return [];
    const court = Array.isArray(row.court) ? row.court[0] : row.court;
    const source = row.reservation_source === "manual" || row.reservation_source === "fixed" ? row.reservation_source : null;
    const slot = {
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
      courtName: court?.name ? String(court.name) : "Cancha",
    }];
  });

  const openTime = clock(club.data.open_time) || "10:00";
  const closeTime = clock(club.data.close_time) || "01:00";
  const evaluated = evaluatePublicAvailability({
    date: input.date,
    now,
    timeZone: profile.timeZone,
    openTime,
    closeTime,
    overnight: club.data.overnight_slot ?? true,
    occupancyStart: clock(club.data.occupancy_start_time) || openTime,
    occupancyEnd: clock(club.data.occupancy_end_time) || closeTime,
    closedDates: (closed.data ?? []).map((row) => String(row.closed_date).slice(0, 10)),
    courts: profile.courts,
    calendar,
    courtId: input.courtId,
    showPrices: profile.showPrices,
    prices,
  });

  const visibleSlots = profile.showOccupied
    ? evaluated.slots
    : evaluated.slots.filter((slot) => slot.state === "available");

  return {
    status: evaluated.status,
    slug: profile.slug,
    clubName: profile.name,
    date: input.date,
    timeZone: profile.timeZone,
    updatedAt: now.toISOString(),
    showPrices: profile.showPrices,
    showOccupied: profile.showOccupied,
    whatsappRequestsEnabled: profile.whatsappRequestsEnabled && Boolean(profile.publicWhatsapp),
    contactPhone: profile.whatsappRequestsEnabled ? profile.publicWhatsapp : null,
    whatsappMessagePrefix: profile.whatsappMessagePrefix,
    infoMessage: profile.infoMessage,
    courts: profile.courts,
    slots: visibleSlots,
  };
}
