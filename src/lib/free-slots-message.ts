import { WEEKDAY_LABELS, addDaysIso, weekdayOf } from "@/lib/class-time";

export type FreeSlotInput = {
  court_id: number;
  start_time: string;
  end_time: string;
  was_played: boolean;
  reservation_status: "free" | "reserved";
  reservation_source: "manual" | "fixed" | null;
  class_block: { label: string } | null;
  tournament_block: { label: string } | null;
};

function minutesOf(clock: string): number {
  const [hour, minute] = clock.split(":").map(Number);
  return hour * 60 + (minute || 0);
}

/** Reloj del complejo. Lo usan el mensaje de Reservas, la imagen y el bot. */
export function clubLocalClock(now: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const pick = (type: string) => parts.find((part) => part.type === type)?.value ?? "00";
  return {
    date: `${pick("year")}-${pick("month")}-${pick("day")}`,
    hour: Number(pick("hour")) % 24,
    minute: Number(pick("minute")),
  };
}

/** Mismo criterio que la celda verde del calendario. */
export function slotIsFree(slot: FreeSlotInput): boolean {
  return (
    !slot.was_played &&
    !slot.tournament_block &&
    !slot.class_block &&
    slot.reservation_status !== "reserved" &&
    slot.reservation_source !== "fixed"
  );
}

/**
 * Turno que entra en el mensaje de WhatsApp de Reservas y en la consulta del bot.
 * Libre, dentro del índice de ocupación, y si hay fromOrder, desde esa hora.
 */
export function slotPublishedAsFree(
  slot: FreeSlotInput,
  input: {
    courts: Array<{ id: number; name: string }>;
    openTime: string;
    window: { start: string; end: string };
    fromOrder?: number;
  }
): boolean {
  if (!input.courts.some((court) => court.id === slot.court_id) || !slotIsFree(slot)) return false;
  const open = minutesOf(input.openTime);
  const start = slot.start_time.slice(0, 5);
  if (dayOrder(start, open) < (input.fromOrder ?? -1)) return false;
  return insideWindow(start, slot.end_time.slice(0, 5), input.window, open);
}

export type FreeSlotQuery = {
  slots: FreeSlotInput[];
  courts: Array<{ id: number; name: string }>;
  openTime: string;
  window: { start: string; end: string };
  fromOrder?: number;
};

/**
 * Turnos que entran en el mensaje de WhatsApp de Reservas.
 * Orden: hora del día del club, después el orden de las canchas.
 */
export function publishedFreeSlots<T extends FreeSlotInput>(input: Omit<FreeSlotQuery, "slots"> & { slots: T[] }): T[] {
  const open = minutesOf(input.openTime);
  const courtIndex = new Map(input.courts.map((court, index) => [court.id, index]));
  return input.slots
    .filter((slot) => slotPublishedAsFree(slot, input))
    .sort((left, right) => {
      const byTime = dayOrder(left.start_time, open) - dayOrder(right.start_time, open);
      if (byTime !== 0) return byTime;
      return (courtIndex.get(left.court_id) ?? 0) - (courtIndex.get(right.court_id) ?? 0);
    });
}

/** Minutos desde el inicio del día del club. Lo de después de medianoche va al final. */
function dayOrder(clock: string, openMinutes: number): number {
  const minutes = minutesOf(clock);
  return minutes < openMinutes ? minutes + 1440 : minutes;
}

/**
 * Día del club y minuto desde el que se publican turnos.
 * Si el club cierra de madrugada, hasta esa hora sigue siendo el día anterior.
 */
export function freeSlotsStart(input: {
  date: string;
  hour: number;
  minute: number;
  openTime: string;
  closeTime: string;
  overnight: boolean;
}): { date: string; fromOrder: number } {
  const open = minutesOf(input.openTime);
  const close = minutesOf(input.closeTime);
  const now = input.hour * 60 + input.minute;
  if (input.overnight && close <= open && now < close) {
    return { date: addDaysIso(input.date, -1), fromOrder: now + 1440 };
  }
  return { date: input.date, fromOrder: now };
}

export type CourtAvailabilityCard = {
  courtId: number;
  courtName: string;
  times: string[];
};

/**
 * Horarios libres de cada cancha, en el orden de las canchas.
 * Misma regla que el mensaje de WhatsApp: con fromOrder se ocultan los turnos que ya pasaron.
 * Las canchas sin libres no entran.
 */
export function courtAvailabilityCards(input: FreeSlotQuery): CourtAvailabilityCard[] {
  const published = publishedFreeSlots(input);
  return input.courts.flatMap((court) => {
    const times = published
      .filter((slot) => slot.court_id === court.id)
      .map((slot) => slot.start_time.slice(0, 5));
    if (times.length === 0) return [];
    return [{ courtId: court.id, courtName: court.name, times }];
  });
}

/** El turno entero cae dentro del rango del índice de ocupación. */
function insideWindow(start: string, end: string, window: { start: string; end: string }, open: number): boolean {
  const windowStart = dayOrder(window.start, open);
  let windowEnd = dayOrder(window.end, open);
  if (windowEnd <= windowStart) windowEnd += 1440;
  const slotStart = dayOrder(start, open);
  let slotEnd = dayOrder(end, open);
  if (slotEnd <= slotStart) slotEnd += 1440;
  return slotStart >= windowStart && slotEnd <= windowEnd;
}

function joinCourts(names: string[]): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} y ${names[names.length - 1]}`;
}

export function freeSlotsBlock(input: FreeSlotQuery & { date: string }): string {
  const open = minutesOf(input.openTime);
  const courtIndex = new Map(input.courts.map((court, index) => [court.id, index]));
  const byStart = new Map<string, number[]>();
  for (const slot of publishedFreeSlots(input)) {
    const start = slot.start_time.slice(0, 5);
    const list = byStart.get(start) ?? [];
    if (!list.includes(slot.court_id)) list.push(slot.court_id);
    byStart.set(start, list);
  }
  const lines = Array.from(byStart.entries())
    .sort(([a], [b]) => dayOrder(a, open) - dayOrder(b, open))
    .map(([start, ids]) => {
      const names = ids
        .sort((a, b) => courtIndex.get(a)! - courtIndex.get(b)!)
        .map((id) => input.courts[courtIndex.get(id)!].name);
      return `-${start} hs ${joinCourts(names)}`;
    });
  const title = `*TURNOS LIBRES ${WEEKDAY_LABELS[weekdayOf(input.date)].toLocaleUpperCase("es-AR")}:*`;
  return [title, ...(lines.length > 0 ? lines : ["Sin turnos libres"])].join("\n");
}
