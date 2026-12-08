import type { SupabaseClient } from "@supabase/supabase-js";
import { durationMinutes, formatDuration, formatLabel, suggestedMatchMinutes } from "@/lib/americano/estimate";
import {
  analyzeFixture,
  autoRoundCount,
  findCourtConflicts,
  generateFixture,
  scheduleMatches,
  validateManualMatch,
} from "@/lib/americano/fixture";
import { requireAmericanoSchedule } from "@/lib/americano/schedule";
import { americanoFinishError, standingsFromScores, validateAmericanoScore, validatePointsTarget } from "@/lib/americano/standings";
import type {
  AmericanoBoard,
  AmericanoEntrant,
  AmericanoFormat,
  AmericanoMatchView,
  AmericanoView,
  CourtConflict,
  DurationSnapshot,
  FixedPair,
  PlannedMatch,
  ScheduledMatch,
  StandingRow,
} from "@/lib/americano/types";
import { isAmericanoFormat } from "@/lib/tournament-format";

export const AMERICANO_SCHEMA_MESSAGE = "Falta aplicar scripts/add-americano-tournaments.sql en la base.";
export { requireAmericanoSchedule };

const FEMALE = new Set(["female", "f", "femenino", "mujer"]);
const MALE = new Set(["male", "m", "masculino", "hombre"]);

type PlayerRow = {
  id: number;
  first_name: string | null;
  last_name: string | null;
  gender: string | null;
};

type StoredMatch = {
  id: number;
  round_number: number | null;
  wave_number: number | null;
  court_id: number | null;
  match_date: string | null;
  start_time: string | null;
  end_time: string | null;
  team1_id: number | null;
  team2_id: number | null;
  points_team1: number | null;
  points_team2: number | null;
  status: string;
};

export function isAmericanoSchemaError(error: { message?: string; code?: string } | null | undefined): boolean {
  const message = error?.message ?? "";
  return (
    error?.code === "42703" ||
    error?.code === "42P01" ||
    error?.code === "PGRST204" ||
    error?.code === "PGRST205" ||
    /points_target|americano_|tournament_entries|tournament_match_players|round_number|points_team1|schema cache/i.test(message)
  );
}

export function readGender(value: string | null | undefined): "male" | "female" | "unknown" {
  const text = (value ?? "").trim().toLowerCase();
  if (FEMALE.has(text)) return "female";
  if (MALE.has(text)) return "male";
  return "unknown";
}

export async function loadAmericanoView(supabase: SupabaseClient, tournamentId: number): Promise<AmericanoView> {
  const tournament = await loadTournament(supabase, tournamentId);
  if (!tournament || !isAmericanoFormat(tournament.format)) {
    throw new Error("Este torneo no es un americano.");
  }
  const format = tournament.format;
  const courts = await loadCourts(supabase);
  const courtIds = parseIds(tournament.group_schedule_court_ids);
  const entrants = format === "americano_pairs"
    ? await loadPairEntrants(supabase, tournamentId)
    : await loadPlayerEntrants(supabase, tournamentId);
  const names = new Map(entrants.map((entrant) => [entrant.id, entrant.name]));
  for (const entrant of entrants) names.set(entrant.id, entrant.name);
  const playerNames = await loadPlayerNames(supabase, entrants);
  const planInput = planInputFrom(format, entrants);
  const generated = generateFixture(format, {
    ...planInput,
    rounds: tournament.americano_rounds ?? null,
    courts: Math.max(1, courtIds.length),
  });
  const stored = await loadStoredMatches(supabase, tournamentId);
  const scheduledPreview = tournament.start_date && tournament.start_time && courtIds.length > 0
    ? scheduleMatches(generated.matches, courtIds, tournament.start_date, tournament.start_time, tournament.match_duration, tournament.transition_minutes ?? 3)
    : [];
  const matches = stored.length > 0
    ? stored.map((match) => toStoredView(match, playerNames, courts))
    : scheduledPreview.map((match) => toPreviewView(match, playerNames, courts));
  const participantIds = format === "americano_pairs"
    ? entrants.map((entrant) => entrant.teamId).filter((id): id is number => id != null)
    : entrants.map((entrant) => entrant.id);
  const quality = generated.blocked ? null : analyzeFixture(format, participantIds, generated.matches, Math.max(1, courtIds.length || 1));
  const scores = stored
    .filter((match) => match.points_team1 != null && match.points_team2 != null)
    .map((match) => ({
      side1Ids: format === "americano_pairs" ? [match.team1_id ?? 0] : sideIds(match, 1),
      side2Ids: format === "americano_pairs" ? [match.team2_id ?? 0] : sideIds(match, 2),
      side1Points: match.points_team1 ?? 0,
      side2Points: match.points_team2 ?? 0,
    }));
  const named = (rows: StandingRow[]) => rows.map((row) => ({ ...row, name: names.get(row.id) ?? playerNames.get(row.id) ?? "Jugador" }));
  const men = entrants.filter((entrant) => entrant.gender === "male");
  const women = entrants.filter((entrant) => entrant.gender === "female");
  return {
    format,
    formatLabel: formatLabel(format),
    status: tournament.status,
    pointsTarget: tournament.points_target ?? 15,
    roundsMode: tournament.americano_rounds == null ? "auto" : "custom",
    rounds: tournament.americano_rounds,
    autoRounds: autoRoundCount(format, { ...planInput, rounds: null, courts: Math.max(1, courtIds.length) }),
    transitionMinutes: tournament.transition_minutes ?? 3,
    matchMinutes: tournament.match_duration,
    durationCustom: Boolean(tournament.americano_duration_custom),
    startDate: tournament.start_date,
    startTime: clock(tournament.start_time),
    maxEntries: tournament.max_entries,
    courtIds,
    courts,
    registrationFee: Number(tournament.registration_fee ?? 0),
    stale: Boolean(tournament.americano_fixture_stale),
    entrants,
    men: men.length,
    women: women.length,
    unknownGender: entrants.filter((entrant) => entrant.gender === "unknown").length,
    blocked: generated.blocked,
    warnings: [
      ...generated.warnings,
      ...(quality?.warnings ?? []),
      ...(format === "americano_mixed" && entrants.some((entrant) => entrant.gender === "unknown")
        ? ["Hay jugadores sin género cargado. No entran en las parejas mixtas hasta que tengan masculino o femenino."]
        : []),
    ],
    conflicts: [],
    current: snapshot(format, generated.matches, courtIds.length, tournament.match_duration, tournament.transition_minutes ?? 3, clock(tournament.start_time), participantIds),
    full: fullSnapshot(format, entrants, tournament.max_entries, courtIds.length, tournament.americano_rounds, tournament.match_duration, tournament.transition_minutes ?? 3, clock(tournament.start_time)),
    matches,
    standings: named(standingsFromScores(participantIds, scores)),
    standingsMen: format === "americano_mixed" ? named(standingsFromScores(men.map((entrant) => entrant.id), scores)) : [],
    standingsWomen: format === "americano_mixed" ? named(standingsFromScores(women.map((entrant) => entrant.id), scores)) : [],
    quality,
    availabilityNote: "Todos los participantes deberán estar disponibles durante la totalidad del torneo.",
  };
}

export async function loadAmericanoBoard(supabase: SupabaseClient, tournamentId: number, name: string): Promise<AmericanoBoard> {
  const view = await loadAmericanoView(supabase, tournamentId);
  return {
    name,
    formatLabel: view.formatLabel,
    pointsTarget: view.pointsTarget,
    upcoming: view.matches
      .filter((match) => match.points1 == null)
      .slice(0, 4)
      .map((match) => ({
        courtName: match.courtName ?? "Cancha",
        start: match.start ?? "",
        side1: match.side1.names.join(" / "),
        side2: match.side2.names.join(" / "),
      })),
    standings: view.standings.slice(0, 8).map((row) => ({
      position: row.position,
      name: row.name,
      pointsFor: row.pointsFor,
    })),
  };
}

export async function saveAmericanoConfig(
  supabase: SupabaseClient,
  tournamentId: number,
  body: Record<string, unknown>,
): Promise<void> {
  const tournament = await loadTournament(supabase, tournamentId);
  if (!tournament || !isAmericanoFormat(tournament.format)) throw new Error("Este torneo no es un americano.");
  if (tournament.status !== "draft") throw new Error("Esta configuración se cambia solo antes de iniciar el torneo.");
  const points = body.pointsTarget == null ? tournament.points_target ?? 15 : Number(body.pointsTarget);
  const pointsError = validatePointsTarget(points);
  if (pointsError) throw new Error(pointsError);
  const custom = body.durationCustom == null ? Boolean(tournament.americano_duration_custom) : Boolean(body.durationCustom);
  const matchMinutes = custom
    ? Math.max(5, Number(body.matchMinutes ?? tournament.match_duration) || tournament.match_duration)
    : suggestedMatchMinutes(points);
  const rounds = body.roundsMode === "auto" || body.rounds == null || body.rounds === ""
    ? null
    : Math.max(1, Math.floor(Number(body.rounds)));
  const schedule = requireAmericanoSchedule(
    body.startDate === undefined ? tournament.start_date : body.startDate,
    body.startTime === undefined ? tournament.start_time : body.startTime,
  );
  if (!schedule.ok) throw new Error(schedule.error);
  const scheduleChanged = schedule.date !== tournament.start_date || schedule.time !== clock(tournament.start_time);
  const updates: Record<string, unknown> = {
    points_target: points,
    americano_rounds: rounds,
    transition_minutes: Math.max(0, Math.floor(Number(body.transitionMinutes ?? tournament.transition_minutes ?? 3))),
    start_time: schedule.time,
    start_date: schedule.date,
    end_date: schedule.date,
    max_entries: body.maxEntries === "" || body.maxEntries == null ? null : Math.max(1, Math.floor(Number(body.maxEntries))),
    group_schedule_court_ids: Array.isArray(body.courtIds) ? body.courtIds.map(Number).filter((id) => Number.isInteger(id)) : parseIds(tournament.group_schedule_court_ids),
    match_duration: matchMinutes,
    americano_duration_custom: custom,
    registration_fee: body.registrationFee == null ? tournament.registration_fee : Math.max(0, Number(body.registrationFee) || 0),
    is_puntuable: false,
    is_grand_prix: false,
  };
  const { error } = await supabase.from("tournaments").update(updates).eq("id", tournamentId);
  if (error) throw new Error(isAmericanoSchemaError(error) ? AMERICANO_SCHEMA_MESSAGE : error.message);
  if (scheduleChanged) await markStale(supabase, tournamentId);
}

export async function addPlayerEntry(supabase: SupabaseClient, tournamentId: number, playerId: number, userId: string): Promise<void> {
  const tournament = await loadTournament(supabase, tournamentId);
  if (!tournament || !isAmericanoFormat(tournament.format) || tournament.format === "americano_pairs") {
    throw new Error("Este americano se inscribe por parejas.");
  }
  if (tournament.status !== "draft") throw new Error("La inscripción ya está cerrada.");
  const existing = await loadPlayerEntrants(supabase, tournamentId);
  if (existing.some((entrant) => entrant.id === playerId)) throw new Error("Ese jugador ya está inscripto.");
  if (tournament.max_entries != null && existing.length >= tournament.max_entries) throw new Error("Se completó el cupo.");
  const { error } = await supabase.from("tournament_entries").insert({ tournament_id: tournamentId, player_id: playerId, user_uid: userId });
  if (error) throw new Error(isAmericanoSchemaError(error) ? AMERICANO_SCHEMA_MESSAGE : error.message);
  await markStale(supabase, tournamentId);
}

export async function removePlayerEntry(supabase: SupabaseClient, tournamentId: number, playerId: number): Promise<void> {
  const tournament = await loadTournament(supabase, tournamentId);
  if (!tournament || tournament.status !== "draft") throw new Error("La inscripción ya está cerrada.");
  const { error } = await supabase.from("tournament_entries").delete().eq("tournament_id", tournamentId).eq("player_id", playerId);
  if (error) throw new Error(error.message);
  await markStale(supabase, tournamentId);
}

export async function generateAndStore(
  supabase: SupabaseClient,
  tournamentId: number,
  userId: string,
  acknowledgeConflicts: boolean,
): Promise<{ conflicts: CourtConflict[]; stored: boolean }> {
  const view = await loadAmericanoView(supabase, tournamentId);
  if (view.status !== "draft") throw new Error("El fixture se genera antes de iniciar el torneo.");
  if (view.blocked) throw new Error(view.blocked);
  const schedule = requireAmericanoSchedule(view.startDate, view.startTime);
  if (!schedule.ok) throw new Error(schedule.error);
  if (view.courtIds.length === 0) throw new Error("Elegí al menos una cancha.");
  const entrants = view.entrants;
  const generated = generateFixture(view.format, {
    ...planInputFrom(view.format, entrants),
    rounds: view.rounds,
    courts: view.courtIds.length,
  });
  if (generated.blocked) throw new Error(generated.blocked);
  const scheduled = scheduleMatches(generated.matches, view.courtIds, schedule.date, schedule.time, view.matchMinutes, view.transitionMinutes);
  const internal = internalConflicts(scheduled);
  if (internal) throw new Error(internal);
  const conflicts = await courtBusy(supabase, schedule.date, view.courtIds, tournamentId, scheduled);
  if (conflicts.length > 0 && !acknowledgeConflicts) return { conflicts, stored: false };
  const { error: deleteError } = await supabase.from("tournament_matches").delete().eq("tournament_id", tournamentId);
  if (deleteError) throw new Error(deleteError.message);
  const names = await loadPlayerNames(supabase, entrants);
  for (const match of scheduled) {
    const note = sideNote(match.side1.playerIds, names) + " vs " + sideNote(match.side2.playerIds, names);
    const { data, error } = await supabase
      .from("tournament_matches")
      .insert({
        tournament_id: tournamentId,
        user_uid: userId,
        phase: "group",
        team1_id: match.side1.teamId,
        team2_id: match.side2.teamId,
        court_id: match.courtId,
        match_date: match.date,
        start_time: match.start,
        end_time: match.end,
        match_order: match.wave,
        round_number: match.round,
        wave_number: match.wave,
        status: "scheduled",
        notes: note,
      })
      .select("id")
      .single();
    if (error || !data) throw new Error(isAmericanoSchemaError(error) ? AMERICANO_SCHEMA_MESSAGE : (error?.message ?? "No se pudo guardar el partido."));
    const players = [
      ...match.side1.playerIds.map((playerId) => ({ match_id: data.id, side: 1, player_id: playerId, user_uid: userId })),
      ...match.side2.playerIds.map((playerId) => ({ match_id: data.id, side: 2, player_id: playerId, user_uid: userId })),
    ];
    const { error: playerError } = await supabase.from("tournament_match_players").insert(players);
    if (playerError) throw new Error(isAmericanoSchemaError(playerError) ? AMERICANO_SCHEMA_MESSAGE : playerError.message);
  }
  await supabase.from("tournaments").update({ americano_fixture_stale: false, end_date: schedule.date }).eq("id", tournamentId);
  return { conflicts, stored: true };
}

export async function movePendingMatch(
  supabase: SupabaseClient,
  tournamentId: number,
  matchId: number,
  courtId: number,
  startTime: string,
): Promise<void> {
  const tournament = await loadTournament(supabase, tournamentId);
  if (!tournament || !isAmericanoFormat(tournament.format)) throw new Error("Este torneo no es un americano.");
  if (tournament.status !== "draft" && tournament.status !== "in_progress") {
    throw new Error("Ese partido ya no se puede mover.");
  }
  const stored = await loadStoredMatches(supabase, tournamentId);
  const current = stored.find((match) => match.id === matchId);
  if (!current) throw new Error("No se encontró el partido.");
  if (current.points_team1 != null || current.points_team2 != null) {
    throw new Error("Un partido con resultado no se mueve.");
  }
  const start = startTime.slice(0, 5);
  const end = endClock(start, tournament.match_duration);
  const players = new Set(current.players.map((player) => player.player_id));
  for (const other of stored) {
    if (other.id === matchId || other.start_time == null || other.end_time == null) continue;
    if (!overlaps(start, end, clock(other.start_time) ?? "", clock(other.end_time) ?? "")) continue;
    if (other.court_id === courtId) throw new Error("Esa cancha ya tiene otro partido en ese horario.");
    if (other.players.some((player) => players.has(player.player_id))) {
      throw new Error("Un jugador de ese partido ya juega en ese horario.");
    }
  }
  const { error } = await supabase
    .from("tournament_matches")
    .update({ court_id: courtId, start_time: start, end_time: end })
    .eq("id", matchId)
    .eq("tournament_id", tournamentId);
  if (error) throw new Error(error.message);
}

export async function saveMatchScore(
  supabase: SupabaseClient,
  tournamentId: number,
  matchId: number,
  points1: number | null,
  points2: number | null,
): Promise<void> {
  const tournament = await loadTournament(supabase, tournamentId);
  if (!tournament || !isAmericanoFormat(tournament.format)) throw new Error("Este torneo no es un americano.");
  if (tournament.status !== "in_progress") throw new Error("Los resultados se cargan con el torneo iniciado.");
  const target = tournament.points_target ?? 15;
  if (points1 == null || points2 == null) {
    const { error } = await supabase
      .from("tournament_matches")
      .update({ points_team1: null, points_team2: null, status: "scheduled" })
      .eq("id", matchId)
      .eq("tournament_id", tournamentId);
    if (error) throw new Error(error.message);
    return;
  }
  const scoreError = validateAmericanoScore(target, points1, points2);
  if (scoreError) throw new Error(scoreError);
  const { error } = await supabase
    .from("tournament_matches")
    .update({ points_team1: points1, points_team2: points2, status: "finished" })
    .eq("id", matchId)
    .eq("tournament_id", tournamentId);
  if (error) throw new Error(isAmericanoSchemaError(error) ? AMERICANO_SCHEMA_MESSAGE : error.message);
}

export async function startAmericano(supabase: SupabaseClient, tournamentId: number, confirmWarnings: boolean): Promise<string[]> {
  const view = await loadAmericanoView(supabase, tournamentId);
  if (view.status !== "draft") throw new Error("El torneo ya fue iniciado.");
  if (view.matches.length === 0 || view.matches.some((match) => match.id == null)) throw new Error("Generá el fixture antes de iniciar.");
  const schedule = requireAmericanoSchedule(view.startDate, view.startTime);
  if (!schedule.ok) throw new Error(schedule.error);
  if (view.stale) throw new Error("Cambió la inscripción o el horario. Volvé a generar el fixture.");
  const pointsError = validatePointsTarget(view.pointsTarget);
  if (pointsError) throw new Error(pointsError);
  if (view.warnings.length > 0 && !confirmWarnings) return view.warnings;
  const { error } = await supabase.from("tournaments").update({ status: "in_progress", is_puntuable: false, is_grand_prix: false }).eq("id", tournamentId);
  if (error) throw new Error(error.message);
  return [];
}

export async function finishAmericano(supabase: SupabaseClient, tournamentId: number): Promise<void> {
  const view = await loadAmericanoView(supabase, tournamentId);
  if (view.status !== "in_progress") throw new Error("El torneo no está en juego.");
  const blocked = americanoFinishError(
    view.pointsTarget,
    view.matches.map((match) => ({
      courtName: match.courtName,
      start: match.start,
      side1: match.side1.names.join(" / "),
      side2: match.side2.names.join(" / "),
      points1: match.points1,
      points2: match.points2,
    })),
  );
  if (blocked) throw new Error(blocked);
  const { error } = await supabase.from("tournaments").update({ status: "finished" }).eq("id", tournamentId);
  if (error) throw new Error(error.message);
}

export async function markAmericanoStale(supabase: SupabaseClient, tournamentId: number): Promise<void> {
  await markStale(supabase, tournamentId);
}

async function markStale(supabase: SupabaseClient, tournamentId: number) {
  await supabase.from("tournaments").update({ americano_fixture_stale: true }).eq("id", tournamentId);
}

async function loadTournament(supabase: SupabaseClient, tournamentId: number) {
  const { data, error } = await supabase
    .from("tournaments")
    .select("id, format, status, points_target, americano_rounds, transition_minutes, start_time, start_date, max_entries, match_duration, americano_fixture_stale, americano_duration_custom, group_schedule_court_ids, registration_fee")
    .eq("id", tournamentId)
    .maybeSingle();
  if (error) throw new Error(isAmericanoSchemaError(error) ? AMERICANO_SCHEMA_MESSAGE : error.message);
  return data as {
    id: number;
    format: string | null;
    status: string;
    points_target: number | null;
    americano_rounds: number | null;
    transition_minutes: number | null;
    start_time: string | null;
    start_date: string | null;
    max_entries: number | null;
    match_duration: number;
    americano_fixture_stale: boolean | null;
    americano_duration_custom: boolean | null;
    group_schedule_court_ids: unknown;
    registration_fee: number | null;
  } | null;
}

async function loadCourts(supabase: SupabaseClient): Promise<Array<{ id: number; name: string }>> {
  const { data, error } = await supabase.from("courts").select("id, name").eq("is_active", true).order("name");
  if (error) return [];
  return (data ?? []).map((court) => ({ id: Number(court.id), name: String(court.name ?? "Cancha") }));
}

async function loadPlayerEntrants(supabase: SupabaseClient, tournamentId: number): Promise<AmericanoEntrant[]> {
  const { data, error } = await supabase
    .from("tournament_entries")
    .select("player_id, player:player_id (id, first_name, last_name, gender)")
    .eq("tournament_id", tournamentId)
    .order("id");
  if (error) throw new Error(isAmericanoSchemaError(error) ? AMERICANO_SCHEMA_MESSAGE : error.message);
  return (data ?? []).map((row) => {
    const player = one(row.player) as PlayerRow | null;
    return {
      id: Number(row.player_id),
      name: personName(player),
      gender: readGender(player?.gender),
      teamId: null,
      playerIds: [Number(row.player_id)],
      partnerName: null,
    };
  });
}

async function loadPairEntrants(supabase: SupabaseClient, tournamentId: number): Promise<AmericanoEntrant[]> {
  const { data, error } = await supabase
    .from("tournament_teams")
    .select("id, display_name, player1:player1_id (id, first_name, last_name, gender), player2:player2_id (id, first_name, last_name, gender)")
    .eq("tournament_id", tournamentId)
    .order("display_order");
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => {
    const left = one(row.player1) as PlayerRow | null;
    const right = one(row.player2) as PlayerRow | null;
    const name = String(row.display_name ?? "").trim() || `${personName(left)} / ${personName(right)}`;
    return {
      id: Number(row.id),
      name,
      gender: "unknown" as const,
      teamId: Number(row.id),
      playerIds: [left?.id ?? 0, right?.id ?? 0].filter((id) => id > 0),
      partnerName: personName(right),
    };
  });
}

function planInputFrom(format: AmericanoFormat, entrants: AmericanoEntrant[]) {
  if (format === "americano_pairs") {
    const pairs: FixedPair[] = entrants.flatMap((entrant) => {
      if (entrant.teamId == null || entrant.playerIds.length !== 2) return [];
      return [{ teamId: entrant.teamId, playerIds: [entrant.playerIds[0], entrant.playerIds[1]] as [number, number] }];
    });
    return { players: [] as number[], pairs, men: [] as number[], women: [] as number[] };
  }
  return {
    players: entrants.map((entrant) => entrant.id),
    pairs: [] as FixedPair[],
    men: entrants.filter((entrant) => entrant.gender === "male").map((entrant) => entrant.id),
    women: entrants.filter((entrant) => entrant.gender === "female").map((entrant) => entrant.id),
  };
}

async function loadStoredMatches(supabase: SupabaseClient, tournamentId: number): Promise<Array<StoredMatch & { players: Array<{ side: number; player_id: number }> }>> {
  const { data, error } = await supabase
    .from("tournament_matches")
    .select("id, round_number, wave_number, court_id, match_date, start_time, end_time, team1_id, team2_id, points_team1, points_team2, status")
    .eq("tournament_id", tournamentId)
    .order("round_number")
    .order("wave_number");
  if (error) throw new Error(isAmericanoSchemaError(error) ? AMERICANO_SCHEMA_MESSAGE : error.message);
  const matches = (data ?? []) as StoredMatch[];
  if (matches.length === 0) return [];
  const { data: players, error: playerError } = await supabase
    .from("tournament_match_players")
    .select("match_id, side, player_id")
    .in("match_id", matches.map((match) => match.id));
  if (playerError) throw new Error(isAmericanoSchemaError(playerError) ? AMERICANO_SCHEMA_MESSAGE : playerError.message);
  const byMatch = new Map<number, Array<{ side: number; player_id: number }>>();
  for (const player of players ?? []) {
    const list = byMatch.get(Number(player.match_id)) ?? [];
    list.push({ side: Number(player.side), player_id: Number(player.player_id) });
    byMatch.set(Number(player.match_id), list);
  }
  return matches.map((match) => ({ ...match, players: byMatch.get(match.id) ?? [] }));
}

function sideIds(match: { players: Array<{ side: number; player_id: number }> }, side: number): number[] {
  return match.players.filter((player) => player.side === side).map((player) => player.player_id);
}

function toStoredView(
  match: StoredMatch & { players: Array<{ side: number; player_id: number }> },
  names: Map<number, string>,
  courts: Array<{ id: number; name: string }>,
): AmericanoMatchView {
  const side = (number: number, teamId: number | null) => {
    const playerIds = match.players.filter((player) => player.side === number).map((player) => player.player_id);
    return { playerIds, names: playerIds.map((id) => names.get(id) ?? "Jugador"), teamId };
  };
  return {
    id: match.id,
    round: match.round_number ?? 0,
    wave: match.wave_number ?? 0,
    courtId: match.court_id,
    courtName: courts.find((court) => court.id === match.court_id)?.name ?? null,
    date: match.match_date,
    start: clock(match.start_time),
    end: clock(match.end_time),
    side1: side(1, match.team1_id),
    side2: side(2, match.team2_id),
    points1: match.points_team1,
    points2: match.points_team2,
    status: match.status,
  };
}

function toPreviewView(match: ScheduledMatch, names: Map<number, string>, courts: Array<{ id: number; name: string }>): AmericanoMatchView {
  const side = (playerIds: [number, number], teamId: number | null) => ({
    playerIds: [...playerIds],
    names: playerIds.map((id) => names.get(id) ?? "Jugador"),
    teamId,
  });
  return {
    id: null,
    round: match.round,
    wave: match.wave,
    courtId: match.courtId,
    courtName: courts.find((court) => court.id === match.courtId)?.name ?? null,
    date: match.date,
    start: match.start,
    end: match.end,
    side1: side(match.side1.playerIds, match.side1.teamId),
    side2: side(match.side2.playerIds, match.side2.teamId),
    points1: null,
    points2: null,
    status: "preview",
  };
}

function snapshot(
  format: AmericanoFormat,
  matches: PlannedMatch[],
  courts: number,
  matchMinutes: number,
  transition: number,
  startTime: string | null,
  participantIds: number[],
): DurationSnapshot | null {
  if (matches.length === 0) return null;
  const quality = analyzeFixture(format, participantIds, matches, Math.max(1, courts || 1));
  const played = Object.values(quality.matchesPerParticipant);
  const minutes = durationMinutes(quality.waves, matchMinutes, transition);
  return {
    rounds: new Set(matches.map((match) => match.round)).size,
    matches: matches.length,
    waves: quality.waves,
    minutes,
    label: formatDuration(minutes),
    endTime: startTime ? endClock(startTime, minutes) : null,
    matchesPerParticipant: played.length === 0 ? "—" : Math.min(...played) === Math.max(...played) ? String(played[0]) : `${Math.min(...played)} a ${Math.max(...played)}`,
  };
}

function fullSnapshot(
  format: AmericanoFormat,
  entrants: AmericanoEntrant[],
  maxEntries: number | null,
  courts: number,
  rounds: number | null,
  matchMinutes: number,
  transition: number,
  startTime: string | null,
): DurationSnapshot | null {
  if (maxEntries == null || maxEntries <= entrants.length || format === "americano_mixed") return null;
  if (format === "americano_pairs") {
    const pairs: FixedPair[] = Array.from({ length: maxEntries }, (_, index) => ({
      teamId: index + 1,
      playerIds: [index * 2 + 1, index * 2 + 2],
    }));
    const plan = generateFixture(format, { players: [], pairs, men: [], women: [], rounds, courts });
    return snapshot(format, plan.matches, courts, matchMinutes, transition, startTime, pairs.map((pair) => pair.teamId));
  }
  const players = Array.from({ length: maxEntries }, (_, index) => index + 1);
  const plan = generateFixture(format, { players, pairs: [], men: [], women: [], rounds, courts });
  return snapshot(format, plan.matches, courts, matchMinutes, transition, startTime, players);
}

async function courtBusy(
  supabase: SupabaseClient,
  date: string,
  courtIds: number[],
  tournamentId: number,
  scheduled: ScheduledMatch[],
): Promise<CourtConflict[]> {
  const busy: CourtConflict[] = [];
  const slots = await supabase
    .from("court_slots")
    .select("court_id, start_time, end_time, was_played, player1_id, player2_id, player3_id, player4_id")
    .eq("slot_date", date)
    .in("court_id", courtIds);
  for (const slot of slots.data ?? []) {
    const used = Boolean(slot.was_played) || [slot.player1_id, slot.player2_id, slot.player3_id, slot.player4_id].some((id) => id != null);
    if (!used) continue;
    busy.push({ courtId: Number(slot.court_id), start: clock(String(slot.start_time)) ?? "", end: clock(String(slot.end_time)) ?? "", label: "Turno" });
  }
  const classes = await supabase
    .from("class_sessions")
    .select("court_id, start_time, end_time")
    .eq("session_date", date)
    .eq("status", "scheduled")
    .in("court_id", courtIds);
  for (const session of classes.data ?? []) {
    busy.push({ courtId: Number(session.court_id), start: clock(String(session.start_time)) ?? "", end: clock(String(session.end_time)) ?? "", label: "Clase" });
  }
  const others = await supabase
    .from("tournament_matches")
    .select("court_id, start_time, end_time, tournament:tournament_id!inner (name, status)")
    .eq("match_date", date)
    .neq("tournament_id", tournamentId)
    .neq("status", "cancelled")
    .neq("tournament.status", "cancelled")
    .in("court_id", courtIds);
  for (const match of others.data ?? []) {
    const tournament = one(match.tournament) as { name?: string | null } | null;
    busy.push({
      courtId: Number(match.court_id),
      start: clock(String(match.start_time)) ?? "",
      end: clock(String(match.end_time)) ?? "",
      label: tournament?.name ? `Torneo ${tournament.name}` : "Otro torneo",
    });
  }
  return findCourtConflicts(scheduled, busy);
}

function internalConflicts(matches: ScheduledMatch[]): string | null {
  for (let left = 0; left < matches.length; left += 1) {
    for (let right = left + 1; right < matches.length; right += 1) {
      const a = matches[left];
      const b = matches[right];
      if (!overlaps(a.start, a.end, b.start, b.end)) continue;
      if (a.courtId === b.courtId) return "Hay dos partidos en la misma cancha al mismo tiempo.";
      const players = new Set([...a.side1.playerIds, ...a.side2.playerIds]);
      if ([...b.side1.playerIds, ...b.side2.playerIds].some((id) => players.has(id))) {
        return "Un jugador quedaría en dos partidos al mismo tiempo.";
      }
    }
  }
  return null;
}

function overlaps(startA: string, endA: string, startB: string, endB: string): boolean {
  return startA < endB && startB < endA;
}

async function loadPlayerNames(supabase: SupabaseClient, entrants: AmericanoEntrant[]): Promise<Map<number, string>> {
  const ids = entrants.flatMap((entrant) => (entrant.teamId == null ? [entrant.id] : []));
  const names = new Map<number, string>();
  if (ids.length === 0) {
    const { data } = await supabase
      .from("tournament_teams")
      .select("player1:player1_id (id, first_name, last_name), player2:player2_id (id, first_name, last_name)")
      .in("id", entrants.map((entrant) => entrant.teamId).filter((id): id is number => id != null));
    for (const row of data ?? []) {
      for (const player of [one(row.player1), one(row.player2)] as Array<PlayerRow | null>) {
        if (player) names.set(player.id, personName(player));
      }
    }
    return names;
  }
  const { data } = await supabase.from("players").select("id, first_name, last_name").in("id", ids);
  for (const player of data ?? []) names.set(Number(player.id), personName(player as PlayerRow));
  return names;
}

function sideNote(ids: number[], names: Map<number, string>): string {
  return ids.map((id) => names.get(id) ?? "Jugador").join(" / ");
}

function personName(player: { first_name?: string | null; last_name?: string | null } | null): string {
  if (!player) return "Jugador";
  return [player.first_name, player.last_name].filter(Boolean).join(" ").trim() || "Jugador";
}

function one<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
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

function clock(value: string | null | undefined): string | null {
  if (!value) return null;
  return String(value).slice(0, 5);
}

function endClock(start: string, minutes: number): string {
  const [hours, mins] = start.split(":").map(Number);
  const total = hours * 60 + mins + minutes;
  const wrapped = ((total % (24 * 60)) + 24 * 60) % (24 * 60);
  return `${String(Math.floor(wrapped / 60)).padStart(2, "0")}:${String(wrapped % 60).padStart(2, "0")}`;
}

export function assertMixedOrIndividual(format: string | null | undefined): asserts format is AmericanoFormat {
  if (!isAmericanoFormat(format)) throw new Error("Este torneo no es un americano.");
}

export { validateManualMatch };
