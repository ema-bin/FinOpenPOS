import type { AmericanoFormat } from "@/lib/americano/types";

/** Minutos sugeridos según los puntos a alcanzar. 11 → 10, 15 → 15, 21 → 20. */
export function suggestedMatchMinutes(points: number): number {
  if (!Number.isFinite(points) || points <= 0) return 15;
  if (points === 11) return 10;
  if (points === 15) return 15;
  if (points === 21) return 20;
  if (points < 11) return Math.max(5, Math.round((10 * points) / 11));
  if (points < 15) return Math.round(10 + ((points - 11) * 5) / 4);
  if (points < 21) return Math.round(15 + ((points - 15) * 5) / 6);
  return Math.round(20 + (points - 21));
}

export function durationMinutes(waves: number, matchMinutes: number, transitionMinutes: number): number {
  if (waves <= 0) return 0;
  const transition = Math.max(0, transitionMinutes);
  return waves * matchMinutes + (waves - 1) * transition;
}

export function formatDuration(totalMinutes: number): string {
  const minutes = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  return `${hours} h ${String(rest).padStart(2, "0")} min`;
}

export function addMinutesToTime(start: string, minutes: number): string {
  const [hours, mins] = start.slice(0, 5).split(":").map((part) => Number(part));
  const total = (Number.isFinite(hours) ? hours : 0) * 60 + (Number.isFinite(mins) ? mins : 0) + minutes;
  const wrapped = ((total % (24 * 60)) + 24 * 60) % (24 * 60);
  return `${String(Math.floor(wrapped / 60)).padStart(2, "0")}:${String(wrapped % 60).padStart(2, "0")}`;
}

export function formatLabel(format: AmericanoFormat): string {
  if (format === "americano_individual") return "Americano individual";
  if (format === "americano_pairs") return "Americano de parejas fijas";
  return "Americano mixto";
}

export function minimumEntrants(format: AmericanoFormat): string {
  if (format === "americano_pairs") return "Hacen falta al menos 2 parejas.";
  if (format === "americano_mixed") return "Hacen falta al menos 2 hombres y 2 mujeres.";
  return "Hacen falta al menos 4 jugadores.";
}
