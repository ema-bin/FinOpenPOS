const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Fecha y hora de inicio obligatorias: definen los turnos que ocupa el americano. */
export function requireAmericanoSchedule(
  date: unknown,
  time: unknown,
): { ok: true; date: string; time: string } | { ok: false; error: string } {
  const startDate = typeof date === "string" ? date.trim() : "";
  const startTime = typeof time === "string" ? time.trim().slice(0, 5) : "";
  if (!DATE_PATTERN.test(startDate)) return { ok: false, error: "Definí la fecha del americano." };
  if (!TIME_PATTERN.test(startTime)) return { ok: false, error: "Definí la hora de inicio." };
  return { ok: true, date: startDate, time: startTime };
}
