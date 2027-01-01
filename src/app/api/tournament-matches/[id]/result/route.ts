export const dynamic = 'force-dynamic'
import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { validateMatchSets, validateSuperTiebreak } from "@/lib/match-validation";
import { buildMastersStandingsInsertRows } from "@/lib/masters-tournament";
import {
  isAmericanoFormat,
  isMastersFormat,
  readTournamentFormat,
  setsToWinMatch,
} from "@/lib/tournament-format";
import {
  buildStandingsInsertRows,
  type StandingsMatchInput,
} from "@/lib/tournament-group-standings";
import { assertRequestModule } from "@/lib/clubs/modules";

async function standingsRowsForGroup(
  supabase: SupabaseClient,
  tournamentId: number,
  groupId: number,
  userId: string,
  teamIds: number[],
  matches: StandingsMatchInput[]
) {
  if (isMastersFormat(await readTournamentFormat(supabase, tournamentId))) {
    return buildMastersStandingsInsertRows(groupId, userId, teamIds, matches);
  }
  return buildStandingsInsertRows(groupId, userId, teamIds, matches);
}

type RouteParams = { params: { id: string } };

// Orden de las rondas de playoffs (de menor a mayor)
const ROUND_ORDER: Record<string, number> = {
  "16avos": 1,
  "octavos": 2,
  "cuartos": 3,
  "semifinal": 4,
  "final": 5,
};

// Obtener todas las rondas anteriores a una ronda dada
function getPreviousRounds(round: string): string[] {
  const currentOrder = ROUND_ORDER[round] || 0;
  return Object.entries(ROUND_ORDER)
    .filter(([_, order]) => order < currentOrder)
    .map(([roundName]) => roundName);
}

// Obtener todas las rondas posteriores a una ronda dada
function getNextRounds(round: string): string[] {
  const currentOrder = ROUND_ORDER[round] || 0;
  return Object.entries(ROUND_ORDER)
    .filter(([_, order]) => order > currentOrder)
    .map(([roundName]) => roundName);
}

export async function POST(req: Request, { params }: RouteParams) {
  const moduleDenied = await assertRequestModule();
  if (moduleDenied) return moduleDenied;
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const matchId = Number(params.id);
  if (Number.isNaN(matchId)) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }

  const body = await req.json();
  const { sets, superTiebreak, photo_url: photoUrl } = body as {
    sets: { team1: number | null; team2: number | null }[];
    superTiebreak?: { team1: number | null; team2: number | null };
    photo_url?: string | null;
  };

  const [s1, s2, s3] = sets ?? [];
  const set1_team1_games = s1?.team1 ?? null;
  const set1_team2_games = s1?.team2 ?? null;
  const set2_team1_games = s2?.team1 ?? null;
  const set2_team2_games = s2?.team2 ?? null;
  const set3_team1_games = s3?.team1 ?? null;
  const set3_team2_games = s3?.team2 ?? null;

  // Obtener el match completo con información del torneo y fase
  const { data: match, error: matchError } = await supabase
    .from("tournament_matches")
    .select("id, user_uid, tournament_id, phase, team1_id, team2_id, tournament_group_id, status, set1_team1_games, set1_team2_games")
    .eq("id", matchId)
    .single();

  if (matchError || !match) {
    return NextResponse.json({ error: "Match not found" }, { status: 404 });
  }

  const tournamentFormat = await readTournamentFormat(supabase, match.tournament_id);
  if (isAmericanoFormat(tournamentFormat)) {
    return NextResponse.json({ error: "Este partido se carga por puntos, no por sets." }, { status: 400 });
  }
  const setsToWin = setsToWinMatch(tournamentFormat);

  const isModification = match && (
    match.status === "finished" || 
    match.set1_team1_games !== null || 
    match.set1_team2_games !== null
  );

  // Obtener torneo y verificar playoffs en paralelo
  const [tournamentResult, playoffsCheckResult] = await Promise.all([
    supabase
      .from("tournaments")
      .select("has_super_tiebreak")
      .eq("id", match.tournament_id)
      .single(),
    match.phase === "group" 
      ? supabase
          .from("tournament_playoffs")
          .select("id")
          .eq("tournament_id", match.tournament_id)
          .limit(1)
      : Promise.resolve({ data: null, error: null })
  ]);

  const { data: tournament, error: tournamentError } = tournamentResult;
  const { data: existingPlayoffs, error: playoffsCheckError } = playoffsCheckResult;

  if (tournamentError || !tournament) {
    return NextResponse.json({ error: "Tournament not found" }, { status: 404 });
  }

  // Validar: si es un match de zona (group) y ya hay playoffs generados, no permitir modificar
  if (match.phase === "group" && !playoffsCheckError && existingPlayoffs && existingPlayoffs.length > 0) {
    return NextResponse.json(
      { error: "No se pueden modificar los resultados de zona una vez generados los playoffs" },
      { status: 403 }
    );
  }

  // Determinar si este match debe usar super tiebreak
  // Si es fase de grupos: usar el valor del torneo
  // Si es playoffs: usar el valor del torneo EXCEPTO para cuartos, semifinal y final (siempre false)
  // Minitorneo: un solo set, sin super TB
  let hasSuperTiebreak = setsToWin === 1 ? false : tournament.has_super_tiebreak;
  let playoffInfo: { round: string; bracket_pos: number } | null = null;
  
  if (match.phase === "playoff") {
    // Obtener la ronda del match
    const { data: playoffData, error: playoffInfoError } = await supabase
      .from("tournament_playoffs")
      .select("round, bracket_pos")
      .eq("match_id", matchId)
      .single();

    if (playoffInfoError || !playoffData) {
      return NextResponse.json(
        { error: "Playoff information not found" },
        { status: 404 }
      );
    }

    playoffInfo = playoffData;
    const currentRound = playoffInfo.round;

    // Validaciones de playoffs - hacer consultas en paralelo cuando sea posible
    const previousRounds = getPreviousRounds(currentRound);
    const nextRounds = getNextRounds(currentRound);
    
    // Preparar consultas para validaciones
    const validationQueries: Promise<any>[] = [];
    
    // Validación 1: Verificar rondas anteriores (solo si hay rondas anteriores)
    if (previousRounds.length > 0) {
      validationQueries.push(
        (async () => {
          const result = await supabase
            .from("tournament_playoffs")
            .select("match_id, round")
            .eq("tournament_id", match.tournament_id)
            .in("round", previousRounds);
          return result;
        })()
      );
    }

    // Validación 2: Verificar rondas posteriores (solo si es modificación y hay rondas posteriores)
    if (isModification && nextRounds.length > 0) {
      validationQueries.push(
        (async () => {
          const result = await supabase
            .from("tournament_playoffs")
            .select("match_id, round")
            .eq("tournament_id", match.tournament_id)
            .in("round", nextRounds);
          return result;
        })()
      );
    }

    // Ejecutar validaciones en paralelo
    const validationResults = await Promise.all(validationQueries);

    // Procesar validación 1: rondas anteriores
    if (previousRounds.length > 0 && validationResults[0]) {
      const { data: previousRoundMatches, error: prevRoundsError } = validationResults[0];
      if (!prevRoundsError && previousRoundMatches && previousRoundMatches.length > 0) {
        // Si el match actual tiene ambos equipos definidos, significa que todos los matches
        // anteriores necesarios ya están completos (jugados o por bye)
        // Si falta algún equipo, entonces hay matches anteriores incompletos
        if (!match.team1_id || !match.team2_id) {
          // El match actual no tiene ambos equipos, verificar qué matches anteriores faltan
          const previousMatchIds = previousRoundMatches.map((p: any) => p.match_id);
          const { data: previousMatches, error: prevMatchesError } = await supabase
            .from("tournament_matches")
            .select("id, status")
            .in("id", previousMatchIds);

          if (!prevMatchesError && previousMatches) {
            const incompleteMatches = previousMatches.filter(m => m.status !== "finished");
            if (incompleteMatches.length > 0) {
              const incompleteRounds = new Set(
                incompleteMatches
                  .map(m => {
                    const playoff = previousRoundMatches.find((p: any) => p.match_id === m.id);
                    return playoff?.round;
                  })
                  .filter(Boolean)
              );
              return NextResponse.json(
                { 
                  error: `No se pueden cargar resultados de ${currentRound} hasta que todas las rondas anteriores estén completas. Rondas incompletas: ${Array.from(incompleteRounds).join(", ")}` 
                },
                { status: 403 }
              );
            }
          }
        }
        // Si el match actual tiene ambos equipos, no hay necesidad de validar rondas anteriores
        // porque ya están resueltos (jugados o por bye)
      }
    }

    // Procesar validación 2: rondas posteriores (solo si es modificación)
    if (isModification && nextRounds.length > 0) {
      const resultIndex = previousRounds.length > 0 ? 1 : 0;
      const { data: nextRoundPlayoffs, error: nextRoundsError } = validationResults[resultIndex] || { data: null, error: null };
      
      if (!nextRoundsError && nextRoundPlayoffs && nextRoundPlayoffs.length > 0) {
        const nextMatchIds = nextRoundPlayoffs.map((p: any) => p.match_id);
        const { data: nextMatches, error: nextMatchesError } = await supabase
          .from("tournament_matches")
          .select("id, status")
          .in("id", nextMatchIds);

        if (!nextMatchesError && nextMatches) {
          const completedNextMatches = nextMatches.filter(m => m.status === "finished");
          if (completedNextMatches.length > 0) {
            const completedRounds = new Set<string>();
            completedNextMatches.forEach(m => {
              const playoff = nextRoundPlayoffs.find((p: any) => p.match_id === m.id);
              if (playoff?.round) {
                completedRounds.add(playoff.round);
              }
            });
            
            if (completedRounds.size > 0) {
              return NextResponse.json(
                { 
                  error: `No se puede modificar un resultado de ${currentRound} porque ya hay resultados cargados en rondas posteriores: ${Array.from(completedRounds).join(", ")}` 
                },
                { status: 403 }
              );
            }
          }
        }
      }
    }

    // Si es cuartos, semifinal o final, siempre false
    if (playoffInfo.round === "cuartos" || playoffInfo.round === "semifinal" || playoffInfo.round === "final") {
      hasSuperTiebreak = false;
    }
  }

  const effectiveSet2Team1 = setsToWin === 1 ? null : set2_team1_games;
  const effectiveSet2Team2 = setsToWin === 1 ? null : set2_team2_games;
  const effectiveSet3Team1 = setsToWin === 1 ? null : set3_team1_games;
  const effectiveSet3Team2 = setsToWin === 1 ? null : set3_team2_games;

  const thirdSetPlayed = effectiveSet3Team1 !== null && effectiveSet3Team2 !== null;
  const providedSuperTiebreak =
    setsToWin === 1
      ? null
      : superTiebreak &&
          superTiebreak.team1 !== null &&
          superTiebreak.team2 !== null
        ? {
            team1: superTiebreak.team1,
            team2: superTiebreak.team2,
          }
        : null;

  if (providedSuperTiebreak && !hasSuperTiebreak) {
    return NextResponse.json(
      { error: "No corresponde registrar un super tie-break para este torneo" },
      { status: 400 }
    );
  }

  if (providedSuperTiebreak) {
    const superValidation = validateSuperTiebreak(
      providedSuperTiebreak.team1,
      providedSuperTiebreak.team2
    );
    if (!superValidation.valid) {
      return NextResponse.json(
        { error: superValidation.error || "Puntuación inválida del super tie-break" },
        { status: 400 }
      );
    }

    if (!thirdSetPlayed) {
      return NextResponse.json(
        { error: "Debe completar el tercer set cuando se registra un super tie-break" },
        { status: 400 }
      );
    }
  }

  let finalSet3Team1Games = effectiveSet3Team1;
  let finalSet3Team2Games = effectiveSet3Team2;
  let thirdSetWinner: "team1" | "team2" | null = null;

  if (thirdSetPlayed) {
    if (effectiveSet3Team1 === effectiveSet3Team2) {
      return NextResponse.json(
        { error: "El tercer set no puede terminar empatado" },
        { status: 400 }
      );
    }
    thirdSetWinner = effectiveSet3Team1! > effectiveSet3Team2! ? "team1" : "team2";
  }

  if (providedSuperTiebreak) {
    const superWinner =
      providedSuperTiebreak.team1 > providedSuperTiebreak.team2 ? "team1" : "team2";
    if (thirdSetWinner && thirdSetWinner !== superWinner) {
      return NextResponse.json(
        { error: "El ganador del super tie-break debe coincidir con el tercer set" },
        { status: 400 }
      );
    }
    thirdSetWinner = superWinner;
  }

  if (hasSuperTiebreak && thirdSetWinner) {
    if (thirdSetWinner === "team1") {
      finalSet3Team1Games = 7;
      finalSet3Team2Games = 6;
    } else {
      finalSet3Team1Games = 6;
      finalSet3Team2Games = 7;
    }
  }

  const superTiebreakPointsToStore =
    hasSuperTiebreak && thirdSetWinner && providedSuperTiebreak
      ? providedSuperTiebreak
      : null;

  // Validar los sets antes de guardar
  const validation = validateMatchSets(
    { team1: set1_team1_games, team2: set1_team2_games },
    { team1: effectiveSet2Team1, team2: effectiveSet2Team2 },
    { team1: finalSet3Team1Games, team2: finalSet3Team2Games },
    hasSuperTiebreak,
    setsToWin
  );

  if (!validation.valid) {
    return NextResponse.json(
      { error: validation.error || "Invalid set scores" },
      { status: 400 }
    );
  }

  const computedSets = [
    { team1: set1_team1_games, team2: set1_team2_games },
  ];
  if (setsToWin > 1) {
    computedSets.push({ team1: effectiveSet2Team1, team2: effectiveSet2Team2 });
  }

  if (finalSet3Team1Games !== null && finalSet3Team2Games !== null) {
    computedSets.push({
      team1: finalSet3Team1Games,
      team2: finalSet3Team2Games,
    });
  }

  let team1Sets = 0;
  let team2Sets = 0;
  let team1GamesTotal = 0;
  let team2GamesTotal = 0;

  computedSets.forEach(({ team1, team2 }) => {
    if (team1 === null || team2 === null) return;
    team1GamesTotal += team1;
    team2GamesTotal += team2;
    if (team1 > team2) team1Sets += 1;
    else if (team2 > team1) team2Sets += 1;
  });

  // Determinar el ganador
  const winnerTeamId = team1Sets > team2Sets ? match.team1_id : match.team2_id;

  // Actualizar el match (has_super_tiebreak ya no es una columna en tournament_matches)
  const updatePayload: Record<string, unknown> = {
    set1_team1_games,
    set1_team2_games,
    set2_team1_games: effectiveSet2Team1,
    set2_team2_games: effectiveSet2Team2,
    set3_team1_games: finalSet3Team1Games,
    set3_team2_games: finalSet3Team2Games,
    super_tiebreak_team1_points: superTiebreakPointsToStore?.team1 ?? null,
    super_tiebreak_team2_points: superTiebreakPointsToStore?.team2 ?? null,
    team1_sets: team1Sets,
    team2_sets: team2Sets,
    team1_games_total: team1GamesTotal,
    team2_games_total: team2GamesTotal,
    status: "finished",
  };
  if (photoUrl !== undefined) {
    updatePayload.photo_url = photoUrl;
  }
  const { error: updateError } = await supabase
    .from("tournament_matches")
    .update(updatePayload)
    .eq("id", matchId);

  if (updateError) {
    console.error("Error updating match result:", updateError);
    return NextResponse.json(
      { error: "Failed to update match result" },
      { status: 500 }
    );
  }

  // Si es un match de fase de grupos, recalcular standings y actualizar partidos de segunda ronda (si es zona de 4)
  if (match.phase === "group" && match.tournament_group_id) {
    // Obtener todos los matches del grupo
    const { data: groupMatches, error: groupMatchesError } = await supabase
      .from("tournament_matches")
      .select(
        "id, tournament_group_id, team1_id, team2_id, team1_sets, team2_sets, team1_games_total, team2_games_total, status, match_order"
      )
      .eq("tournament_id", match.tournament_id)
      .eq("phase", "group")
      .eq("tournament_group_id", match.tournament_group_id)
      .order("id", { ascending: true });

    if (!groupMatchesError && groupMatches) {
      // Verificar si es una zona de 4 equipos (tiene 4 partidos)
      if (groupMatches.length === 4) {
        // Identificar partidos de primera ronda (tienen equipos asignados) y segunda ronda (tienen null)
        const firstRoundMatches = groupMatches.filter(m => m.team1_id && m.team2_id && m.id !== matchId);
        const secondRoundMatches = groupMatches.filter(m => !m.team1_id || !m.team2_id);
        
        // Si acabamos de terminar un partido de primera ronda, actualizar los de segunda ronda
        const justFinishedMatch = groupMatches.find(m => m.id === matchId);
        if (justFinishedMatch && justFinishedMatch.team1_id && justFinishedMatch.team2_id && justFinishedMatch.status === "finished") {
          // Este es un partido de primera ronda que acaba de terminar
          // Obtener el otro partido de primera ronda
          const otherFirstRoundMatch = firstRoundMatches.find(m => m.id !== matchId);
          
          if (otherFirstRoundMatch && otherFirstRoundMatch.status === "finished") {
            // Ambos partidos de primera ronda están terminados, actualizar los de segunda ronda
            const winner1 = (justFinishedMatch.team1_sets ?? 0) > (justFinishedMatch.team2_sets ?? 0) 
              ? justFinishedMatch.team1_id 
              : justFinishedMatch.team2_id;
            const loser1 = (justFinishedMatch.team1_sets ?? 0) > (justFinishedMatch.team2_sets ?? 0) 
              ? justFinishedMatch.team2_id 
              : justFinishedMatch.team1_id;
            
            const winner2 = (otherFirstRoundMatch.team1_sets ?? 0) > (otherFirstRoundMatch.team2_sets ?? 0) 
              ? otherFirstRoundMatch.team1_id 
              : otherFirstRoundMatch.team2_id;
            const loser2 = (otherFirstRoundMatch.team1_sets ?? 0) > (otherFirstRoundMatch.team2_sets ?? 0) 
              ? otherFirstRoundMatch.team2_id 
              : otherFirstRoundMatch.team1_id;
            
            // Partido 3: Ganador 1vs4 vs Ganador 2vs3 (ronda de ganadores)
            // Partido 4: Perdedor 1vs4 vs Perdedor 2vs3 (ronda de perdedores)
            const winnersMatch = secondRoundMatches[0]; // Primer partido de segunda ronda
            const losersMatch = secondRoundMatches[1]; // Segundo partido de segunda ronda
            
            if (winnersMatch) {
              await supabase
                .from("tournament_matches")
                .update({
                  team1_id: winner1,
                  team2_id: winner2,
                  status: "scheduled", // Asegurar que esté en scheduled si estaba en otro estado
                })
                .eq("id", winnersMatch.id);
            }
            
            if (losersMatch) {
              await supabase
                .from("tournament_matches")
                .update({
                  team1_id: loser1,
                  team2_id: loser2,
                  status: "scheduled", // Asegurar que esté en scheduled si estaba en otro estado
                })
                .eq("id", losersMatch.id);
            }
          }
        }
      }
      const { data: groupTeams, error: groupTeamsError } = await supabase
        .from("tournament_group_teams")
        .select("team_id")
        .eq("tournament_group_id", match.tournament_group_id);

      if (!groupTeamsError && groupTeams) {
        const standingsInsert = await standingsRowsForGroup(
          supabase,
          match.tournament_id,
          match.tournament_group_id,
          user.id,
          groupTeams.map((gt) => gt.team_id),
          groupMatches as StandingsMatchInput[]
        );

        await supabase
          .from("tournament_group_standings")
          .delete()
          .eq("tournament_group_id", match.tournament_group_id);

        if (standingsInsert.length > 0) {
          const { error: standingsError } = await supabase
            .from("tournament_group_standings")
            .insert(standingsInsert);

          if (standingsError) {
            console.error("Error updating standings:", standingsError);
          }
        }
      }
    }
  }

  // Si es un match de playoffs, avanzar el ganador a la siguiente ronda
  // Usar playoffInfo que ya se obtuvo en las validaciones anteriores
  if (match.phase === "playoff" && winnerTeamId && playoffInfo) {
    const currentRound = playoffInfo.round;
    const currentBracketPos = playoffInfo.bracket_pos;

    // Determinar la siguiente ronda
    const getNextRound = (round: string): string | null => {
      const roundOrder: Record<string, string> = {
        "16avos": "octavos",
        "octavos": "cuartos",
        "cuartos": "semifinal",
        "semifinal": "final",
      };
      return roundOrder[round] || null;
    };

    const nextRound = getNextRound(currentRound);

    if (nextRound) {
      // Buscar el match de la siguiente ronda que tiene referencia a este match
      const currentRoundLabel = currentRound.charAt(0).toUpperCase() + currentRound.slice(1);
      const sourcePattern = `Ganador ${currentRoundLabel}${currentBracketPos}`;
      
      // Buscar el match de la siguiente ronda con filtro optimizado (usar .or() para filtrar en la DB)
      const { data: nextRoundPlayoffs, error: nextRoundError } = await supabase
        .from("tournament_playoffs")
        .select("match_id, bracket_pos, source_team1, source_team2")
        .eq("tournament_id", match.tournament_id)
        .eq("round", nextRound)
        .or(`source_team1.eq.${sourcePattern},source_team2.eq.${sourcePattern}`)
        .limit(1)
        .maybeSingle();

      if (!nextRoundError && nextRoundPlayoffs) {
        // Obtener el match siguiente
        const { data: nextMatch, error: nextMatchError } = await supabase
          .from("tournament_matches")
          .select("team1_id, team2_id, status")
          .eq("id", nextRoundPlayoffs.match_id)
          .single();

        if (!nextMatchError && nextMatch) {
          // Determinar qué campo actualizar basado en source_team1 o source_team2
          let updateField: string;
          if (nextRoundPlayoffs.source_team1 === sourcePattern) {
            updateField = "team1_id";
          } else if (nextRoundPlayoffs.source_team2 === sourcePattern) {
            updateField = "team2_id";
          } else {
            // Fallback: usar el campo vacío
            if (!nextMatch.team1_id) {
              updateField = "team1_id";
            } else if (!nextMatch.team2_id) {
              updateField = "team2_id";
            } else {
              // Ambos llenos, no debería pasar pero usamos team2 como fallback
              updateField = "team2_id";
            }
          }

          const updateData: Record<string, any> = { [updateField]: winnerTeamId };

          // Si ahora tiene ambos equipos, actualizar el status a "scheduled"
          const willHaveBothTeams =
            (updateField === "team1_id" && nextMatch.team2_id) ||
            (updateField === "team2_id" && nextMatch.team1_id);
          
          if (willHaveBothTeams && nextMatch.status !== "scheduled") {
            updateData.status = "scheduled";
          }

          const { error: advanceError } = await supabase
            .from("tournament_matches")
            .update(updateData)
            .eq("id", nextRoundPlayoffs.match_id);

          if (advanceError) {
            console.error("Error advancing winner to next round:", advanceError);
            // No fallamos el request completo, solo logueamos el error
          }
        }
      }
    }
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request, { params }: RouteParams) {
  const moduleDenied = await assertRequestModule();
  if (moduleDenied) return moduleDenied;
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const matchId = Number(params.id);
  if (Number.isNaN(matchId)) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }

  // Obtener el match completo con toda la información necesaria en una sola consulta
  const { data: match, error: matchError } = await supabase
    .from("tournament_matches")
    .select("id, user_uid, tournament_id, phase, team1_id, team2_id, tournament_group_id, team1_sets, team2_sets")
    .eq("id", matchId)
    .single();

  if (matchError || !match) {
    return NextResponse.json({ error: "Match not found" }, { status: 404 });
  }

  if (isAmericanoFormat(await readTournamentFormat(supabase, match.tournament_id))) {
    return NextResponse.json({ error: "Este partido se carga por puntos, no por sets." }, { status: 400 });
  }

  // Preparar consultas en paralelo según el tipo de match
  const parallelQueries: Promise<any>[] = [];
  
  // Si es grupo, verificar playoffs
  if (match.phase === "group") {
    parallelQueries.push(
      (async () => {
        const result = await supabase
          .from("tournament_playoffs")
          .select("id")
          .eq("tournament_id", match.tournament_id)
          .limit(1);
        return result;
      })()
    );
  }

  // Si es playoff, obtener info de playoff y validar rondas posteriores
  let playoffInfo: { round: string; bracket_pos: number } | null = null;
  if (match.phase === "playoff") {
    parallelQueries.push(
      (async () => {
        const result = await supabase
          .from("tournament_playoffs")
          .select("round, bracket_pos")
          .eq("match_id", matchId)
          .single();
        return result;
      })()
    );
  }

  // Ejecutar consultas en paralelo
  const results = await Promise.all(parallelQueries);

  // Procesar resultados
  if (match.phase === "group") {
    const { data: existingPlayoffs, error: playoffsCheckError } = results[0];
    if (!playoffsCheckError && existingPlayoffs && existingPlayoffs.length > 0) {
      return NextResponse.json(
        { error: "No se pueden limpiar los resultados de zona una vez generados los playoffs" },
        { status: 403 }
      );
    }
  }

  if (match.phase === "playoff") {
    const resultIndex = match.phase === "group" ? 1 : 0;
    const { data: playoffData, error: playoffInfoError } = results[resultIndex];
    
    if (playoffInfoError || !playoffData) {
      return NextResponse.json({ error: "Playoff information not found" }, { status: 404 });
    }

    playoffInfo = playoffData;
    if (!playoffInfo) {
      return NextResponse.json({ error: "Playoff info not found" }, { status: 404 });
    }
    const currentRound = playoffInfo.round;
    const nextRounds = getNextRounds(currentRound);
    
    if (nextRounds.length > 0) {
      // Verificar si hay algún resultado en rondas posteriores
      const { data: nextRoundPlayoffs, error: nextRoundsError } = await supabase
        .from("tournament_playoffs")
        .select("match_id, round")
        .eq("tournament_id", match.tournament_id)
        .in("round", nextRounds);

      if (!nextRoundsError && nextRoundPlayoffs && nextRoundPlayoffs.length > 0) {
        const nextMatchIds = nextRoundPlayoffs.map((p: any) => p.match_id);
        const { data: nextMatches, error: nextMatchesError } = await supabase
          .from("tournament_matches")
          .select("id, status")
          .in("id", nextMatchIds);

        if (!nextMatchesError && nextMatches) {
          const completedNextMatches = nextMatches.filter(m => m.status === "finished");
          if (completedNextMatches.length > 0) {
            const completedRounds = new Set<string>();
            completedNextMatches.forEach(m => {
              const playoff = nextRoundPlayoffs.find((p: any) => p.match_id === m.id);
              if (playoff?.round) {
                completedRounds.add(playoff.round);
              }
            });
            
            if (completedRounds.size > 0) {
              return NextResponse.json(
                { 
                  error: `No se puede limpiar un resultado de ${currentRound} porque ya hay resultados cargados en rondas posteriores: ${Array.from(completedRounds).join(", ")}` 
                },
                { status: 403 }
              );
            }
          }
        }
      }
    }
  }

  // Si es un match de playoffs, necesitamos revertir el avance del ganador a la siguiente ronda
  let winnerTeamIdToRemove: number | null = null;
  if (match.phase === "playoff" && playoffInfo) {
    // Calcular ganador usando los datos que ya tenemos del match
    const t1sets = match.team1_sets ?? 0;
    const t2sets = match.team2_sets ?? 0;
    if (t1sets > t2sets) {
      winnerTeamIdToRemove = match.team1_id;
    } else if (t2sets > t1sets) {
      winnerTeamIdToRemove = match.team2_id;
    }

    // Si hay un ganador, buscar y limpiar en la siguiente ronda
    if (winnerTeamIdToRemove) {
      const currentRound = playoffInfo.round;
      const currentBracketPos = playoffInfo.bracket_pos;

      // Determinar la siguiente ronda
      const getNextRound = (round: string): string | null => {
        const roundOrder: Record<string, string> = {
          "16avos": "octavos",
          "octavos": "cuartos",
          "cuartos": "semifinal",
          "semifinal": "final",
        };
        return roundOrder[round] || null;
      };

      const nextRound = getNextRound(currentRound);

      if (nextRound) {
        // Buscar el match de la siguiente ronda con filtro optimizado en la DB
        const currentRoundLabel = currentRound.charAt(0).toUpperCase() + currentRound.slice(1);
        const sourcePattern = `Ganador ${currentRoundLabel}${currentBracketPos}`;
        
        const { data: nextRoundPlayoff, error: nextRoundError } = await supabase
          .from("tournament_playoffs")
          .select("match_id, bracket_pos, source_team1, source_team2")
          .eq("tournament_id", match.tournament_id)
          .eq("round", nextRound)
          .or(`source_team1.eq.${sourcePattern},source_team2.eq.${sourcePattern}`)
          .limit(1)
          .maybeSingle();

        if (!nextRoundError && nextRoundPlayoff) {
          // Obtener el match siguiente
          const { data: nextMatch, error: nextMatchError } = await supabase
            .from("tournament_matches")
            .select("team1_id, team2_id, status")
            .eq("id", nextRoundPlayoff.match_id)
            .single();

          if (!nextMatchError && nextMatch) {
            // Determinar qué campo limpiar basado en source_team1 o source_team2
            let updateField: string | null = null;
            if (nextRoundPlayoff.source_team1 === sourcePattern) {
              updateField = "team1_id";
            } else if (nextRoundPlayoff.source_team2 === sourcePattern) {
              updateField = "team2_id";
            }

            if (updateField) {
              // Verificar que el team_id en ese campo sea el ganador que estamos removiendo
              const currentTeamId = updateField === "team1_id" ? nextMatch.team1_id : nextMatch.team2_id;
              
              if (currentTeamId === winnerTeamIdToRemove) {
                const updateData: Record<string, any> = { [updateField]: null };

                // Si ahora no tiene ambos equipos, cambiar el status a "scheduled"
                const willHaveBothTeams = 
                  (updateField === "team1_id" && nextMatch.team2_id) ||
                  (updateField === "team2_id" && nextMatch.team1_id);
                
                if (!willHaveBothTeams && nextMatch.status !== "scheduled") {
                  updateData.status = "scheduled";
                }

                const { error: revertError } = await supabase
                  .from("tournament_matches")
                  .update(updateData)
                  .eq("id", nextRoundPlayoff.match_id);

                if (revertError) {
                  console.error("Error reverting winner advance:", revertError);
                  // No fallamos el request completo, solo logueamos el error
                }
              }
            }
          }
        }
      }
    }
  }

  // Limpiar todos los resultados del match (incl. foto)
  const { error: updateError } = await supabase
    .from("tournament_matches")
    .update({
      set1_team1_games: null,
      set1_team2_games: null,
      set2_team1_games: null,
      set2_team2_games: null,
      set3_team1_games: null,
      set3_team2_games: null,
      super_tiebreak_team1_points: null,
      super_tiebreak_team2_points: null,
      team1_sets: 0,
      team2_sets: 0,
      team1_games_total: 0,
      team2_games_total: 0,
      photo_url: null,
      status: "scheduled",
    })
    .eq("id", matchId);

  if (updateError) {
    console.error("Error clearing match result:", updateError);
    return NextResponse.json(
      { error: "Failed to clear match result" },
      { status: 500 }
    );
  }

  // Si es un match de fase de grupos, recalcular standings
  if (match.phase === "group" && match.tournament_group_id) {
    // Similar lógica a la del POST pero recalculando con los resultados actualizados
    const { data: groupMatches, error: groupMatchesError } = await supabase
      .from("tournament_matches")
      .select(
        "id, tournament_group_id, team1_id, team2_id, team1_sets, team2_sets, team1_games_total, team2_games_total, status, match_order"
      )
      .eq("tournament_id", match.tournament_id)
      .eq("phase", "group")
      .eq("tournament_group_id", match.tournament_group_id);

    if (!groupMatchesError && groupMatches) {
      const { data: groupTeams, error: groupTeamsError } = await supabase
        .from("tournament_group_teams")
        .select("team_id")
        .eq("tournament_group_id", match.tournament_group_id);

      if (!groupTeamsError && groupTeams) {
        const standingsInsert = await standingsRowsForGroup(
          supabase,
          match.tournament_id,
          match.tournament_group_id,
          user.id,
          groupTeams.map((gt) => gt.team_id),
          groupMatches as StandingsMatchInput[]
        );

        await supabase
          .from("tournament_group_standings")
          .delete()
          .eq("tournament_group_id", match.tournament_group_id);

        if (standingsInsert.length > 0) {
          const { error: standingsError } = await supabase
            .from("tournament_group_standings")
            .insert(standingsInsert);

          if (standingsError) {
            console.error("Error updating standings:", standingsError);
          }
        }
      }
    }
  }

  return NextResponse.json({ ok: true });
}
