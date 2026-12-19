/**
 * Consulta de disponibilidad de canchas, independiente del canal.
 * Solo lee el calendario ya generado. No crea turnos ni reservas.
 * La regla de publicación es la misma que el mensaje de Reservas y el bot.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { isIsoDate } from "@/lib/class-time";
import { blocksForCourtSlot, type OccupancySession } from "@/lib/class-occupancy";
import { durationMinutes } from "@/lib/court-availability";
import {
  clubLocalClock,
  freeSlotsStart,
  publishedFreeSlots,
  type FreeSlotInput,
} from "@/lib/free-slots-message";
import { listTournamentOccupancy } from "@/lib/tournament-court-occupancy";

export type ClubAvailabilityStatus =
  | "AVAILABLE"
  | "FULLY_BOOKED"
  | "SCHEDULE_NOT_GENERATED"
  | "CLOSED"
  | "NO_ELIGIBLE_SLOTS"
  | "ERROR";

export type ClubAvailabilitySlot = {
  courtName: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
};

export type ClubAvailabilityResult = {
  status: ClubAvailabilityStatus;
  clubId: number;
  clubName: string;
  date: string;
  timeZone: string;
  contact: string | null;
  slots: ClubAvailabilitySlot[];
};

export type ClubAvailabilityCourt = { id: number; name: string };

export type ClubAvailabilityClub = {
  clubId: number;
  clubName: string;
  timeZone: string;
  openTime: string;
  closeTime: string;
  overnight: boolean;
  occupancyStart: string;
  occupancyEnd: string;
  contact: string | null;
  courts: ClubAvailabilityCourt[];
  closedDates: string[];
};

export type ClubAvailabilityCalendarSlot = FreeSlotInput & {
  courtName: string;
  date: string;
};

export type ClubAvailabilitySnapshot = {
  club: ClubAvailabilityClub;
  calendar: ClubAvailabilityCalendarSlot[];
};

function clock(value: unknown): string {
  return String(value ?? "").slice(0, 5);
}

function day(value: unknown): string {
  return String(value ?? "").slice(0, 10);
}

function missingOccupancyColumn(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return error.code === "42703" || error.code === "PGRST204" || /occupancy_(start|end)_time/i.test(error.message ?? "");
}

function missingRelation(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return error.code === "42P01" || error.code === "PGRST205" || /does not exist|schema cache/i.test(error.message ?? "");
}

function emptyResult(
  club: Pick<ClubAvailabilityClub, "clubId" | "clubName" | "timeZone" | "contact">,
  date: string,
  status: ClubAvailabilityStatus
): ClubAvailabilityResult {
  return {
    status,
    clubId: club.clubId,
    clubName: club.clubName,
    date,
    timeZone: club.timeZone,
    contact: club.contact,
    slots: [],
  };
}

/** Evalúa un día ya cargado. No consulta la base ni genera horarios. */
export function evaluateClubAvailability(input: {
  snapshot: ClubAvailabilitySnapshot;
  date: string;
  now: Date;
}): ClubAvailabilityResult {
  const { club } = input.snapshot;
  if (!isIsoDate(input.date)) {
    return emptyResult(club, input.date, "ERROR");
  }
  if (club.closedDates.includes(input.date)) {
    return emptyResult(club, input.date, "CLOSED");
  }

  const clockNow = clubLocalClock(input.now, club.timeZone);
  const start = freeSlotsStart({
    date: clockNow.date,
    hour: clockNow.hour,
    minute: clockNow.minute,
    openTime: club.openTime,
    closeTime: club.closeTime,
    overnight: club.overnight,
  });
  if (input.date < start.date) {
    return emptyResult(club, input.date, "NO_ELIGIBLE_SLOTS");
  }
  if (input.snapshot.calendar.length === 0) {
    return emptyResult(club, input.date, "SCHEDULE_NOT_GENERATED");
  }

  const fromOrder = input.date === start.date ? start.fromOrder : undefined;
  const published = publishedFreeSlots({
    slots: input.snapshot.calendar,
    courts: club.courts,
    openTime: club.openTime,
    window: { start: club.occupancyStart, end: club.occupancyEnd },
    fromOrder,
  });

  if (published.length === 0) {
    return emptyResult(club, input.date, "FULLY_BOOKED");
  }

  return {
    status: "AVAILABLE",
    clubId: club.clubId,
    clubName: club.clubName,
    date: input.date,
    timeZone: club.timeZone,
    contact: club.contact,
    slots: published.map((slot) => ({
      courtName: slot.courtName,
      startTime: slot.start_time.slice(0, 5),
      endTime: slot.end_time.slice(0, 5),
      durationMinutes: durationMinutes(slot.start_time, slot.end_time),
    })),
  };
}

async function loadClubRow(service: SupabaseClient, clubId: number) {
  const full = await service
    .from("clubs")
    .select(
      "id, name, timezone, reservation_contact, is_active, open_time, close_time, overnight_slot, occupancy_start_time, occupancy_end_time"
    )
    .eq("id", clubId)
    .maybeSingle();
  if (!full.error || !missingOccupancyColumn(full.error)) return full;
  return service
    .from("clubs")
    .select("id, name, timezone, reservation_contact, is_active, open_time, close_time, overnight_slot")
    .eq("id", clubId)
    .maybeSingle();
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

/**
 * Canchas habilitadas para WhatsApp, si el complejo ya tiene esa configuración.
 * No exige que el bot conversacional esté habilitado.
 */
async function whatsappCourtFilter(
  service: SupabaseClient,
  clubId: number
): Promise<{ publicName: string | null; adminPhone: string | null; courtIds: number[] | null }> {
  const settings = await service
    .from("club_whatsapp_settings")
    .select("public_name, admin_whatsapp_phone, whatsapp_courts_mode")
    .eq("club_id", clubId)
    .maybeSingle();
  if (settings.error) {
    if (missingRelation(settings.error) || settings.error.code === "42703" || settings.error.code === "PGRST204") {
      return { publicName: null, adminPhone: null, courtIds: null };
    }
    throw new Error(settings.error.message);
  }
  if (!settings.data) return { publicName: null, adminPhone: null, courtIds: null };

  const publicName = settings.data.public_name ? String(settings.data.public_name) : null;
  const adminPhone = settings.data.admin_whatsapp_phone ? String(settings.data.admin_whatsapp_phone) : null;
  if (settings.data.whatsapp_courts_mode !== "selected") {
    return { publicName, adminPhone, courtIds: null };
  }
  const courts = await service.from("club_whatsapp_courts").select("court_id").eq("club_id", clubId);
  if (courts.error) {
    if (missingRelation(courts.error)) return { publicName, adminPhone, courtIds: null };
    throw new Error(courts.error.message);
  }
  return {
    publicName,
    adminPhone,
    courtIds: (courts.data ?? []).map((row) => Number(row.court_id)),
  };
}

export async function loadClubAvailabilityClub(
  service: SupabaseClient,
  clubId: number
): Promise<ClubAvailabilityClub | null> {
  const club = await loadClubRow(service, clubId);
  if (club.error || !club.data || club.data.is_active === false) return null;

  const [courts, whatsapp] = await Promise.all([
    service.from("courts").select("id, name").eq("club_id", clubId).eq("is_active", true).order("id", { ascending: true }),
    whatsappCourtFilter(service, clubId),
  ]);
  if (courts.error) throw new Error(courts.error.message);

  const activeCourts = (courts.data ?? []).map((row) => ({ id: Number(row.id), name: String(row.name) }));
  const eligible = whatsapp.courtIds
    ? activeCourts.filter((court) => whatsapp.courtIds!.includes(court.id))
    : activeCourts;

  const openTime = clock(club.data.open_time) || "10:00";
  const closeTime = clock(club.data.close_time) || "01:00";
  return {
    clubId,
    clubName: whatsapp.publicName || String(club.data.name),
    timeZone: String(club.data.timezone || "America/Argentina/Buenos_Aires"),
    openTime,
    closeTime,
    overnight: club.data.overnight_slot ?? true,
    occupancyStart:
      clock("occupancy_start_time" in club.data ? club.data.occupancy_start_time : null) || openTime,
    occupancyEnd:
      clock("occupancy_end_time" in club.data ? club.data.occupancy_end_time : null) || closeTime,
    contact: whatsapp.adminPhone || (club.data.reservation_contact ? String(club.data.reservation_contact) : null),
    courts: eligible,
    closedDates: [],
  };
}

export async function loadClubAvailabilitySnapshot(
  service: SupabaseClient,
  clubId: number,
  date: string
): Promise<ClubAvailabilitySnapshot | null> {
  const club = await loadClubAvailabilityClub(service, clubId);
  if (!club) return null;

  const [slots, classSessions, tournamentSessions] = await Promise.all([
    service
      .from("court_slots")
      .select("court_id, slot_date, start_time, end_time, reservation_status, reservation_source, was_played, court:court_id ( name )")
      .eq("club_id", clubId)
      .eq("slot_date", date),
    loadClassOccupancy(service, clubId, date),
    listTournamentOccupancy(service, date, clubId),
  ]);
  if (slots.error) throw new Error(slots.error.message);

  const eligible = new Set(club.courts.map((court) => court.id));
  const calendar: ClubAvailabilityCalendarSlot[] = (slots.data ?? []).flatMap((row) => {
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
      date: day(row.slot_date),
    }];
  });

  return { club, calendar };
}

export async function getClubAvailability(
  service: SupabaseClient,
  input: { clubId: number; date: string; now?: Date }
): Promise<ClubAvailabilityResult> {
  const now = input.now ?? new Date();
  try {
    const snapshot = await loadClubAvailabilitySnapshot(service, input.clubId, input.date);
    if (!snapshot) {
      return {
        status: "ERROR",
        clubId: input.clubId,
        clubName: "",
        date: input.date,
        timeZone: "America/Argentina/Buenos_Aires",
        contact: null,
        slots: [],
      };
    }
    return evaluateClubAvailability({ snapshot, date: input.date, now });
  } catch (error) {
    console.error("[club-availability] consulta falló", {
      clubId: input.clubId,
      date: input.date,
      message: error instanceof Error ? error.message : "error",
    });
    return {
      status: "ERROR",
      clubId: input.clubId,
      clubName: "",
      date: input.date,
      timeZone: "America/Argentina/Buenos_Aires",
      contact: null,
      slots: [],
    };
  }
}
