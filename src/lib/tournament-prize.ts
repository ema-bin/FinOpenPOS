/** Porcentaje entre 0 y 100, con dos decimales. null si no es válido. */
export function parsePrizePercent(value: unknown): number | null {
  if (value == null || value === "" || typeof value === "boolean") return null;
  const percent = Number(value);
  if (!Number.isFinite(percent) || percent < 0 || percent > 100) return null;
  return Math.round(percent * 100) / 100;
}

export const PRIZE_PERCENT_ERROR = "El porcentaje a repartir tiene que estar entre 0 y 100";
