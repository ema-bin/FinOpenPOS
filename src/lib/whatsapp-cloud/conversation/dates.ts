import { addDaysIso, weekdayOf, WEEKDAY_LABELS } from "@/lib/class-time";
import { todayInTimeZone } from "@/lib/clubs/schedule";
import { normalizeSearchText } from "@/lib/whatsapp-cloud/conversation/text";

export type DateParse =
  | { kind: "date"; date: string }
  | { kind: "ambiguous"; dates: string[] }
  | { kind: "invalid" }
  | { kind: "past"; date: string }
  | { kind: "none" };

const WEEKDAYS: Record<string, number> = {
  domingo: 0,
  lunes: 1,
  martes: 2,
  miercoles: 3,
  jueves: 4,
  viernes: 5,
  sabado: 6,
};

function validIso(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function nextWeekday(today: string, weekday: number, allowToday: boolean): string {
  const current = weekdayOf(today);
  let delta = (weekday - current + 7) % 7;
  if (delta === 0 && !allowToday) delta = 7;
  return addDaysIso(today, delta);
}

/**
 * Fechas dichas por el jugador. "lunes" el mismo lunes es ambiguo:
 * puede ser hoy o el lunes que viene.
 */
export function parseSpokenDate(text: string, now: Date, timeZone: string): DateParse {
  const today = todayInTimeZone(now, timeZone);
  const normalized = normalizeSearchText(text);
  if (!normalized) return { kind: "none" };

  if (normalized === "hoy") return { kind: "date", date: today };
  if (normalized === "manana") return { kind: "date", date: addDaysIso(today, 1) };
  if (normalized === "pasado manana") return { kind: "date", date: addDaysIso(today, 2) };

  const weekday = WEEKDAYS[normalized];
  if (weekday != null) {
    if (weekdayOf(today) === weekday) {
      return { kind: "ambiguous", dates: [today, addDaysIso(today, 7)] };
    }
    return { kind: "date", date: nextWeekday(today, weekday, false) };
  }

  const compact = text.trim().toLowerCase().replace(/\s/g, "");
  const full = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(compact);
  const short = /^(\d{1,2})[/-](\d{1,2})$/.exec(compact);
  let iso: string | null = null;
  if (full) iso = validIso(Number(full[3]), Number(full[2]), Number(full[1]));
  else if (short) {
    const year = Number(today.slice(0, 4));
    iso = validIso(year, Number(short[2]), Number(short[1]));
    if (iso && iso < today) {
      const nextYear = validIso(year + 1, Number(short[2]), Number(short[1]));
      iso = nextYear;
    }
  } else if (/^\d/.test(normalized)) {
    return { kind: "invalid" };
  } else {
    return { kind: "none" };
  }

  if (!iso) return { kind: "invalid" };
  if (iso < today) return { kind: "past", date: iso };
  return { kind: "date", date: iso };
}

export function formatLongDate(iso: string): string {
  const weekday = WEEKDAY_LABELS[weekdayOf(iso)].toLowerCase();
  const day = Number(iso.slice(8, 10));
  const months = [
    "enero",
    "febrero",
    "marzo",
    "abril",
    "mayo",
    "junio",
    "julio",
    "agosto",
    "septiembre",
    "octubre",
    "noviembre",
    "diciembre",
  ];
  return `${weekday} ${day} de ${months[Number(iso.slice(5, 7)) - 1]}`;
}

export function formatShortDate(iso: string): string {
  return `${WEEKDAY_LABELS[weekdayOf(iso)]} ${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
}
