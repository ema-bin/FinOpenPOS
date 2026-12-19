/**
 * Disponibilidad de canchas, independiente del canal.
 * Solo mira horarios que ya existen en el calendario. No genera turnos.
 */

import { rangesOverlap, weekdayOf } from "@/lib/class-time";
import { timeInTariffRange } from "@/lib/court-pricing-history";

export const COURT_PLAYER_SPOTS = 4;

export type AvailabilityStatus =
  | "AVAILABLE"
  | "FULLY_BOOKED"
  | "SCHEDULE_NOT_GENERATED"
  | "CLOSED"
  | "NO_ELIGIBLE_SLOTS";

export type AvailabilitySlot = {
  id: number;
  clubId: number;
  courtId: number;
  courtName: string;
  date: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  pricePerPlayer: number | null;
  priceTotal: number | null;
  currency: "ARS";
};

export type AvailabilityResult = {
  status: AvailabilityStatus;
  clubId: number;
  date: string;
  slots: AvailabilitySlot[];
  page: { offset: number; limit: number; total: number };
};

export type CalendarSlot = {
  id: number;
  courtId: number;
  courtName: string;
  courtActive: boolean;
  date: string;
  startTime: string;
  endTime: string;
  reservationStatus: "free" | "reserved";
  wasPlayed: boolean;
  hasOperationalRecord: boolean;
};

export type OccupancyBlock = {
  courtId: number;
  startTime: string;
  endTime: string;
};

export type FixedHold = {
  courtId: number;
  weekday: number;
  startTime: string;
  endTime: string;
  validFrom: string;
  validUntil: string | null;
  suspendedFrom: string | null;
  suspendedUntil: string | null;
  exceptionDates: string[];
};

export type PriceRule = {
  courtId: number;
  startTime: string;
  endTime: string;
  pricePerPlayer: number;
  validFrom: string;
  validUntil: string | null;
};

export type AvailabilityQuery = {
  clubId: number;
  date: string;
  now: Date;
  timeZone: string;
  /** Minutos mínimos entre ahora y el inicio. */
  minNoticeMinutes: number;
  courtId?: number | null;
  /** null = todas las canchas activas. */
  enabledCourtIds: number[] | null;
  /** true si el complejo marcó el día como cerrado. Sin fuente, false. */
  closed: boolean;
  slots: CalendarSlot[];
  blocks: OccupancyBlock[];
  fixedHolds: FixedHold[];
  prices: PriceRule[];
  offset?: number;
  limit?: number;
};

export function durationMinutes(start: string, end: string): number {
  const startMin = clockMinutes(start);
  let endMin = clockMinutes(end);
  if (endMin <= startMin) endMin += 24 * 60;
  return endMin - startMin;
}

function clockMinutes(time: string): number {
  const [hours, minutes] = time.slice(0, 5).split(":").map(Number);
  return hours * 60 + minutes;
}

/** Instante de inicio del turno en la zona del complejo. */
export function slotStartsAt(date: string, startTime: string, timeZone: string): Date {
  const clock = startTime.slice(0, 5);
  const guess = new Date(`${date}T${clock}:00Z`);
  const shown = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(guess);
  const part = (type: string) => shown.find((item) => item.type === type)?.value ?? "00";
  const asUtc = Date.UTC(
    Number(part("year")),
    Number(part("month")) - 1,
    Number(part("day")),
    Number(part("hour")),
    Number(part("minute"))
  );
  const offset = asUtc - guess.getTime();
  return new Date(guess.getTime() - offset);
}

export function priceForSlot(prices: PriceRule[], courtId: number, date: string, startTime: string): number | null {
  const matches = prices
    .filter(
      (rule) =>
        rule.courtId === courtId &&
        rule.validFrom <= date &&
        (rule.validUntil == null || rule.validUntil > date) &&
        timeInTariffRange(startTime, rule.startTime, rule.endTime)
    )
    .sort((a, b) => b.startTime.localeCompare(a.startTime));
  return matches[0] ? matches[0].pricePerPlayer : null;
}

function fixedHoldCovers(hold: FixedHold, slot: CalendarSlot, weekday: number): boolean {
  if (hold.courtId !== slot.courtId || hold.weekday !== weekday) return false;
  if (slot.date < hold.validFrom) return false;
  if (hold.validUntil && slot.date > hold.validUntil) return false;
  if (hold.suspendedFrom && hold.suspendedUntil && slot.date >= hold.suspendedFrom && slot.date <= hold.suspendedUntil) {
    return false;
  }
  if (hold.exceptionDates.includes(slot.date)) return false;
  return rangesOverlap(
    { start: slot.startTime, end: slot.endTime },
    { start: hold.startTime, end: hold.endTime }
  );
}

export function slotIsFree(input: {
  slot: CalendarSlot;
  blocks: OccupancyBlock[];
  fixedHolds: FixedHold[];
}): boolean {
  const { slot } = input;
  if (!slot.courtActive) return false;
  if (slot.reservationStatus === "reserved") return false;
  if (slot.wasPlayed || slot.hasOperationalRecord) return false;
  if (
    input.blocks.some(
      (block) =>
        block.courtId === slot.courtId &&
        rangesOverlap({ start: slot.startTime, end: slot.endTime }, { start: block.startTime, end: block.endTime })
    )
  ) {
    return false;
  }
  const weekday = weekdayOf(slot.date);
  if (input.fixedHolds.some((hold) => fixedHoldCovers(hold, slot, weekday))) return false;
  return true;
}

/**
 * Clasifica un día. `slots` tiene que ser solo lo generado para ese complejo y fecha.
 * Un arreglo vacío es agenda no generada, salvo que el día esté cerrado.
 */
export function queryAvailability(query: AvailabilityQuery): AvailabilityResult {
  const offset = Math.max(0, query.offset ?? 0);
  const limit = Math.max(1, query.limit ?? 50);
  const empty = (status: AvailabilityStatus): AvailabilityResult => ({
    status,
    clubId: query.clubId,
    date: query.date,
    slots: [],
    page: { offset, limit, total: 0 },
  });

  if (query.closed) return empty("CLOSED");
  if (query.slots.length === 0) return empty("SCHEDULE_NOT_GENERATED");

  const enabled = query.enabledCourtIds == null ? null : new Set(query.enabledCourtIds);
  const noticeMs = Math.max(0, query.minNoticeMinutes) * 60_000;
  const eligible: AvailabilitySlot[] = [];
  let sawCandidate = false;

  for (const slot of query.slots) {
    if (query.courtId != null && slot.courtId !== query.courtId) continue;
    if (!slot.courtActive) continue;
    if (enabled && !enabled.has(slot.courtId)) continue;
    sawCandidate = true;
    if (!slotIsFree({ slot, blocks: query.blocks, fixedHolds: query.fixedHolds })) continue;
    const starts = slotStartsAt(slot.date, slot.startTime, query.timeZone);
    if (starts.getTime() < query.now.getTime() + noticeMs) continue;
    const price = priceForSlot(query.prices, slot.courtId, slot.date, slot.startTime);
    eligible.push({
      id: slot.id,
      clubId: query.clubId,
      courtId: slot.courtId,
      courtName: slot.courtName,
      date: slot.date,
      startTime: slot.startTime.slice(0, 5),
      endTime: slot.endTime.slice(0, 5),
      durationMinutes: durationMinutes(slot.startTime, slot.endTime),
      pricePerPlayer: price,
      priceTotal: price == null ? null : price * COURT_PLAYER_SPOTS,
      currency: "ARS",
    });
  }

  eligible.sort((a, b) => a.startTime.localeCompare(b.startTime) || a.courtName.localeCompare(b.courtName, "es"));

  if (eligible.length === 0) {
    const anyFree = query.slots.some((slot) => slotIsFree({ slot, blocks: query.blocks, fixedHolds: query.fixedHolds }));
    return empty(anyFree || !sawCandidate ? "NO_ELIGIBLE_SLOTS" : "FULLY_BOOKED");
  }

  return {
    status: "AVAILABLE",
    clubId: query.clubId,
    date: query.date,
    slots: eligible.slice(offset, offset + limit),
    page: { offset, limit, total: eligible.length },
  };
}
