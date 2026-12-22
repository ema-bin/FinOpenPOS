import { addDaysIso } from "@/lib/public-portal/dates";

export function shiftVisibleWindow(input: {
  windowStart: string;
  selectedDate: string;
  today: string;
  direction: -1 | 1;
}): { windowStart: string; selectedDate: string } {
  const rawStart = addDaysIso(input.windowStart, input.direction * 7);
  const windowStart = rawStart < input.today ? input.today : rawStart;
  const windowEnd = addDaysIso(windowStart, 6);
  const selectedDate =
    input.selectedDate < windowStart || input.selectedDate > windowEnd ? windowStart : input.selectedDate;
  return { windowStart, selectedDate };
}

export function nextAvailabilityDate(input: {
  status: string;
  date: string;
  today: string;
  nextAvailable: string | null;
}): string {
  if (input.status === "NO_ELIGIBLE_SLOTS" && input.date === input.today) {
    return addDaysIso(input.today, 1);
  }
  if (input.nextAvailable) return input.nextAvailable;
  return addDaysIso(input.date, 1);
}

export function emptyAvailabilityActionLabel(input: {
  status: string;
  date: string;
  today: string;
  nextAvailable: string | null;
}): string {
  if (input.status === "NO_ELIGIBLE_SLOTS" && input.date === input.today) return "Ver turnos de mañana";
  if (input.nextAvailable) return "Ver próximo día disponible";
  return "Elegir otra fecha";
}
