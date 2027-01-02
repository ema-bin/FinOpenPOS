const WEEKDAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

export const BOOKING_REMINDER_MIN_MINUTES = 45;
export const BOOKING_REMINDER_MAX_MINUTES = 150;

export type BookingNotice = {
  date: string;
  startTime: string;
  courtName: string;
  clubName: string;
  timeZone?: string;
};

function clock(value: string): string {
  return value.slice(0, 5);
}

function day(value: string): string {
  return value.slice(0, 10);
}

export function todayInTimeZone(timeZone: string, now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function addDaysIso(date: string, days: number): string {
  const [year, month, dayOfMonth] = day(date).split("-").map(Number);
  const next = new Date(Date.UTC(year, (month || 1) - 1, (dayOfMonth || 1) + days));
  return next.toISOString().slice(0, 10);
}

/** Minutos hasta el turno en la zona del complejo. Negativo si ya empezó. */
export function minutesUntilBooking(slotDate: string, startTime: string, timeZone: string, now = new Date()): number {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "00";
  const nowLocalMs = Date.UTC(
    Number(get("year")),
    Number(get("month")) - 1,
    Number(get("day")),
    Number(get("hour")),
    Number(get("minute"))
  );
  const [year, month, dayOfMonth] = day(slotDate).split("-").map(Number);
  const [hours, minutes] = clock(startTime).split(":").map(Number);
  const slotLocalMs = Date.UTC(year, (month || 1) - 1, dayOfMonth || 1, hours || 0, minutes || 0);
  return Math.floor((slotLocalMs - nowLocalMs) / 60_000);
}

export function shouldSendBookingReminder(minutesUntil: number): boolean {
  return minutesUntil >= BOOKING_REMINDER_MIN_MINUTES && minutesUntil <= BOOKING_REMINDER_MAX_MINUTES;
}

export function bookingReminderId(slotId: number, date: string): string {
  return `booking-reminder:${slotId}:${day(date)}`;
}

export function playerNotificationCopy(notificationId: string, type: string): {
  title: string;
  body: string;
  url: string;
} | null {
  const id = notificationId.trim();
  if (!id || type === "test" || id.startsWith("test")) return null;
  if (id.startsWith("booking-reserved:")) {
    return { title: "Turno reservado", body: "Tu turno quedó confirmado.", url: "/mis-turnos" };
  }
  if (id.startsWith("booking-cancelled:")) {
    return { title: "Turno cancelado", body: "Se canceló uno de tus turnos.", url: "/mis-turnos" };
  }
  if (id.startsWith("booking-reminder:")) {
    return { title: "Recordatorio de turno", body: "Tu turno empieza en un rato.", url: "/mis-turnos" };
  }
  if (id.startsWith("fixed-created:")) {
    return { title: "Turno fijo reservado", body: "Quedó registrado tu turno fijo.", url: "/mis-turnos" };
  }
  if (id.startsWith("fixed-cancelled:")) {
    return { title: "Turno fijo cancelado", body: "Se dio de baja tu turno fijo.", url: "/mis-turnos" };
  }
  if (type === "booking") {
    return { title: "Aviso de turno", body: "Hay una novedad en tus turnos.", url: "/mis-turnos" };
  }
  return { title: "PadelCentral", body: "Tenés una novedad.", url: "/notificaciones" };
}

function whenLabel(date: string, startTime: string, timeZone: string, now = new Date()): string {
  const today = todayInTimeZone(timeZone, now);
  const time = clock(startTime);
  if (day(date) === today) return `hoy a las ${time}`;
  if (day(date) === addDaysIso(today, 1)) return `mañana a las ${time}`;
  const label = new Intl.DateTimeFormat("es-AR", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(`${day(date)}T12:00:00Z`));
  return `${label}, ${time}`;
}

function placeLabel(courtName: string, clubName: string): string {
  const court = courtName.trim() || "Cancha";
  const club = clubName.trim() || "el complejo";
  return `${court} · ${club}`;
}

export function bookingReservedCopy(notice: BookingNotice, now = new Date()) {
  const timeZone = notice.timeZone || "America/Argentina/Buenos_Aires";
  return {
    title: "Turno reservado",
    body: `${whenLabel(notice.date, notice.startTime, timeZone, now)} · ${placeLabel(notice.courtName, notice.clubName)}`,
  };
}

export function bookingCancelledCopy(notice: BookingNotice, now = new Date()) {
  const timeZone = notice.timeZone || "America/Argentina/Buenos_Aires";
  return {
    title: "Turno cancelado",
    body: `Se canceló tu turno de ${whenLabel(notice.date, notice.startTime, timeZone, now)} en ${notice.clubName.trim() || "el complejo"}.`,
  };
}

export function bookingReminderCopy(notice: BookingNotice) {
  return {
    title: "Tu turno es en un rato",
    body: `${clock(notice.startTime)} · ${placeLabel(notice.courtName, notice.clubName)}`,
  };
}

export function weekdayName(weekday: number): string {
  return WEEKDAYS[((weekday % 7) + 7) % 7] ?? "semana";
}

export function fixedBookingCreatedCopy(input: { weekday: number; startTime: string; clubName: string }) {
  return {
    title: "Turno fijo reservado",
    body: `Quedó tu turno fijo de los ${weekdayName(input.weekday)} a las ${clock(input.startTime)} en ${input.clubName.trim() || "el complejo"}.`,
  };
}

export function fixedBookingCancelledCopy(input: { weekday: number; startTime: string; clubName: string }) {
  return {
    title: "Turno fijo cancelado",
    body: `Se dio de baja tu turno fijo de los ${weekdayName(input.weekday)} a las ${clock(input.startTime)} en ${input.clubName.trim() || "el complejo"}.`,
  };
}
