import { AUDIT_TIMEZONE } from "./env";

export function todayInAuditZone(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: AUDIT_TIMEZONE,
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

export function dayNumber(date: string): string {
  return String(Number(date.slice(8, 10)));
}
