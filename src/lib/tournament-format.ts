import type { SupabaseClient } from "@supabase/supabase-js";

import type { AmericanoFormat } from "@/lib/americano/types";

/** Formatos conocidos. Cada uno distinto de `standard` tiene su propia puerta. */
export const TOURNAMENT_FORMATS = [
  "standard",
  "minitorneo",
  "master",
  "americano_individual",
  "americano_pairs",
  "americano_mixed",
] as const;

export type TournamentFormat = (typeof TOURNAMENT_FORMATS)[number];

export function isTournamentFormat(value: unknown): value is TournamentFormat {
  return (
    value === "standard" ||
    value === "minitorneo" ||
    value === "master" ||
    value === "americano_individual" ||
    value === "americano_pairs" ||
    value === "americano_mixed"
  );
}

export function isMastersFormat(value: unknown): boolean {
  return value === "master";
}

export function isMinitorneoFormat(value: unknown): boolean {
  return value === "minitorneo";
}

export function isAmericanoFormat(value: unknown): value is AmericanoFormat {
  return value === "americano_individual" || value === "americano_pairs" || value === "americano_mixed";
}

/**
 * Sets necesarios para ganar un partido (best-of).
 * Minitorneo = 1 set; estándar / master = 2 sets.
 * Los americanos no usan esta regla (van a puntos).
 */
export function setsToWinMatch(format: unknown): 1 | 2 {
  return isMinitorneoFormat(format) ? 1 : 2;
}

/**
 * Lee el formato sin cambiar el resto del torneo.
 * Si la columna todavía no existe, se toma el formato de siempre.
 */
export async function readTournamentFormat(
  supabase: SupabaseClient,
  tournamentId: number
): Promise<TournamentFormat> {
  try {
    const { data, error } = await supabase
      .from("tournaments")
      .select("format")
      .eq("id", tournamentId)
      .maybeSingle();
    if (error || !data) return "standard";
    const format = (data as { format?: string | null }).format;
    if (isTournamentFormat(format)) return format;
    return "standard";
  } catch {
    return "standard";
  }
}

/** Ids de torneos Master dentro de una lista. Si la columna no existe, ninguno. */
export async function loadMastersTournamentIds(
  supabase: SupabaseClient,
  tournamentIds: number[]
): Promise<Set<number>> {
  if (tournamentIds.length === 0) return new Set();
  try {
    const { data, error } = await supabase
      .from("tournaments")
      .select("id, format")
      .in("id", tournamentIds);
    if (error || !Array.isArray(data)) return new Set();
    const ids = new Set<number>();
    for (const row of data as Array<{ id?: number; format?: string | null }>) {
      if (row.id != null && isMastersFormat(row.format)) ids.add(row.id);
    }
    return ids;
  } catch {
    return new Set();
  }
}
