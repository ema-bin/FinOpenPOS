import type { SupabaseClient } from "@supabase/supabase-js";
import { generateFixture, scheduleMatches } from "@/lib/americano/fixture";
import type { OccupancySession } from "@/lib/class-occupancy";
import { isAmericanoFormat } from "@/lib/tournament-format";
import type { AmericanoFormat, FixedPair } from "@/lib/americano/types";

/**
 * Turnos ocupados por torneo ese día.
 * Entran partidos guardados de cualquier estado del torneo salvo cancelado.
 * Si un americano en inscripción tiene fecha/hora/canchas e inscriptos pero todavía
 * no guardó el fixture, se usa el horario previsto para marcarlo igual.
 */
export async function listTournamentOccupancy(
  supabase: SupabaseClient,
  date: string,
  clubId?: number,
): Promise<OccupancySession[]> {
  const stored = await listStoredMatchOccupancy(supabase, date, clubId);
  const withMatches = new Set(
    (await tournamentIdsWithMatches(supabase, date, clubId)).map(Number),
  );
  const preview = await listAmericanoPreviewOccupancy(supabase, date, withMatches, clubId);
  return [...stored, ...preview];
}

async function listStoredMatchOccupancy(
  supabase: SupabaseClient,
  date: string,
  clubId?: number,
): Promise<OccupancySession[]> {
  let query = supabase
    .from("tournament_matches")
    .select(
      `
        court_id, start_time, end_time, status,
        notes,
        tournament:tournament_id!inner (name, status),
        team1:team1_id (
          display_name,
          player1:player1_id (last_name),
          player2:player2_id (last_name)
        ),
        team2:team2_id (
          display_name,
          player1:player1_id (last_name),
          player2:player2_id (last_name)
        )
      `,
    )
    .eq("match_date", date)
    .neq("status", "cancelled")
    .neq("tournament.status", "cancelled")
    .not("court_id", "is", null)
    .not("start_time", "is", null)
    .not("end_time", "is", null);
  if (clubId != null) query = query.eq("club_id", clubId);
  const { data, error } = await query;

  if (error) {
    throw new Error(`Failed to fetch tournament occupancy: ${error.message}`);
  }

  return (data ?? []).flatMap((row) => {
    const courtId = Number(row.court_id);
    const startTime = String(row.start_time ?? "");
    const endTime = String(row.end_time ?? "");
    if (!Number.isFinite(courtId) || !startTime || !endTime) return [];
    const tournament = firstOf(row.tournament as { name: string | null } | { name: string | null }[] | null);
    const teams = [teamLabel(row.team1), teamLabel(row.team2)].filter(Boolean).join(" vs ");
    const rotating = teams ? "" : String((row as { notes?: string | null }).notes ?? "").trim();
    const label = [tournament?.name?.trim(), teams || rotating].filter(Boolean).join(" · ") || "Partido";
    return [
      {
        courtId,
        startTime,
        endTime,
        status: "scheduled",
        label,
      },
    ];
  });
}

async function tournamentIdsWithMatches(
  supabase: SupabaseClient,
  date: string,
  clubId?: number,
): Promise<number[]> {
  let query = supabase
    .from("tournament_matches")
    .select("tournament_id")
    .eq("match_date", date)
    .neq("status", "cancelled");
  if (clubId != null) query = query.eq("club_id", clubId);
  const { data, error } = await query;
  if (error) throw new Error(`Failed to fetch tournament matches: ${error.message}`);
  return Array.from(new Set((data ?? []).map((row) => Number(row.tournament_id)).filter((id) => Number.isFinite(id))));
}

async function listAmericanoPreviewOccupancy(
  supabase: SupabaseClient,
  date: string,
  alreadyStored: Set<number>,
  clubId?: number,
): Promise<OccupancySession[]> {
  let query = supabase
    .from("tournaments")
    .select(
      "id, name, format, status, start_date, start_time, match_duration, transition_minutes, americano_rounds, group_schedule_court_ids",
    )
    .eq("start_date", date)
    .neq("status", "cancelled")
    .in("format", ["americano_individual", "americano_pairs", "americano_mixed"]);
  if (clubId != null) query = query.eq("club_id", clubId);
  const { data, error } = await query;

  if (error) {
    if (/americano_|format|schema cache/i.test(error.message)) return [];
    throw new Error(`Failed to fetch americano occupancy: ${error.message}`);
  }

  const sessions: OccupancySession[] = [];
  for (const row of data ?? []) {
    const tournamentId = Number(row.id);
    if (!Number.isFinite(tournamentId) || alreadyStored.has(tournamentId)) continue;
    if (!isAmericanoFormat(row.format)) continue;
    const format = row.format as AmericanoFormat;
    const courtIds = parseIds(row.group_schedule_court_ids);
    const startTime = String(row.start_time ?? "").slice(0, 5);
    if (courtIds.length === 0 || !/^\d{2}:\d{2}$/.test(startTime)) continue;

    const plan = await planInputFor(supabase, tournamentId, format);
    if (!plan) continue;
    const generated = generateFixture(format, {
      ...plan,
      rounds: row.americano_rounds == null ? null : Number(row.americano_rounds),
      courts: courtIds.length,
    });
    if (generated.blocked || generated.matches.length === 0) continue;

    const scheduled = scheduleMatches(
      generated.matches,
      courtIds,
      date,
      startTime,
      Number(row.match_duration) || 10,
      Number(row.transition_minutes) || 3,
    );
    const label = String(row.name ?? "Americano").trim() || "Americano";
    for (const match of scheduled) {
      sessions.push({
        courtId: match.courtId,
        startTime: match.start,
        endTime: match.end,
        status: "scheduled",
        label,
      });
    }
  }
  return sessions;
}

async function planInputFor(
  supabase: SupabaseClient,
  tournamentId: number,
  format: AmericanoFormat,
): Promise<{ players: number[]; pairs: FixedPair[]; men: number[]; women: number[] } | null> {
  if (format === "americano_pairs") {
    const { data, error } = await supabase
      .from("tournament_teams")
      .select("id, player1_id, player2_id")
      .eq("tournament_id", tournamentId);
    if (error) return null;
    const pairs: FixedPair[] = (data ?? []).flatMap((row) => {
      const teamId = Number(row.id);
      const player1Id = Number(row.player1_id);
      const player2Id = Number(row.player2_id);
      if (!Number.isFinite(teamId) || !Number.isFinite(player1Id) || !Number.isFinite(player2Id)) return [];
      return [{ teamId, playerIds: [player1Id, player2Id] as [number, number] }];
    });
    if (pairs.length < 2) return null;
    return { players: [], pairs, men: [], women: [] };
  }

  const { data, error } = await supabase
    .from("tournament_entries")
    .select("player_id, player:player_id (gender)")
    .eq("tournament_id", tournamentId);
  if (error) return null;
  const players = (data ?? [])
    .map((row) => Number(row.player_id))
    .filter((id) => Number.isFinite(id));
  if (format === "americano_individual") {
    if (players.length < 4) return null;
    return { players, pairs: [], men: [], women: [] };
  }

  const men: number[] = [];
  const women: number[] = [];
  for (const row of data ?? []) {
    const id = Number(row.player_id);
    if (!Number.isFinite(id)) continue;
    const gender = String(firstOf(row.player as { gender?: string | null } | { gender?: string | null }[] | null)?.gender ?? "").toLowerCase();
    if (["female", "f", "femenino", "mujer"].includes(gender)) women.push(id);
    else if (["male", "m", "masculino", "hombre"].includes(gender)) men.push(id);
  }
  if (men.length < 2 || women.length < 2) return null;
  return { players: [], pairs: [], men, women };
}

function parseIds(value: unknown): number[] {
  const source = typeof value === "string" ? safeJson(value) : value;
  if (!Array.isArray(source)) return [];
  return source.map(Number).filter((id) => Number.isInteger(id) && id > 0);
}

function safeJson(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    return [];
  }
}

function firstOf<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

function teamLabel(team: unknown): string {
  const row = firstOf(
    team as
      | {
          display_name?: string | null;
          player1?: { last_name?: string | null } | { last_name?: string | null }[] | null;
          player2?: { last_name?: string | null } | { last_name?: string | null }[] | null;
        }
      | null,
  );
  if (!row) return "";
  if (row.display_name?.trim()) return row.display_name.trim();
  const left = firstOf(row.player1)?.last_name?.trim();
  const right = firstOf(row.player2)?.last_name?.trim();
  return [left, right].filter(Boolean).join(" / ");
}
