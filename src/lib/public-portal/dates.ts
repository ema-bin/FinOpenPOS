export const DEFAULT_PUBLIC_TIMEZONE = "America/Argentina/Buenos_Aires";

export function clubTimeZone(value?: string | null): string {
  const zone = (value ?? "").trim();
  return zone || DEFAULT_PUBLIC_TIMEZONE;
}

export function todayInZone(timeZone: string, now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: clubTimeZone(timeZone),
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function addDaysIso(date: string, days: number): string {
  const value = new Date(`${date}T12:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export function weekdayShort(date: string): string {
  return new Date(`${date}T12:00:00Z`)
    .toLocaleDateString("es-AR", { weekday: "short" })
    .replace(".", "")
    .toUpperCase();
}

export function dayNumber(date: string): string {
  return String(Number(date.slice(8, 10)));
}

export function longDate(date: string): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("es-AR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

export function relativeDayLabel(date: string, today: string): string | null {
  if (date === today) return "Hoy";
  if (date === addDaysIso(today, 1)) return "Mañana";
  return null;
}

export function formatClubTime(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("es-AR", {
    timeZone: clubTimeZone(timeZone),
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(iso));
}

export function updatedAtLabel(iso: string, timeZone: string, now = new Date()): string {
  const elapsed = Math.max(0, now.getTime() - new Date(iso).getTime());
  if (elapsed < 45_000) return "Actualizado recién";
  if (elapsed < 90_000) return "Actualizado hace 1 minuto";
  if (elapsed < 60 * 60_000) return `Actualizado hace ${Math.round(elapsed / 60_000)} minutos`;
  return `Actualizado a las ${formatClubTime(iso, timeZone)}`;
}

export function isUsablePublicDate(value: string | null | undefined, today: string): value is string {
  return Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value) && value >= today);
}
