import type { PlannedMatch, StandingRow } from "@/lib/americano/types";

export function validatePointsTarget(value: number): string | null {
  if (!Number.isInteger(value) || value < 1) return "Los puntos a alcanzar tienen que ser un entero positivo.";
  return null;
}

export type FinishCheckMatch = {
  courtName: string | null;
  start: string | null;
  side1: string;
  side2: string;
  points1: number | null;
  points2: number | null;
};

function finishMatchLabel(match: FinishCheckMatch): string {
  const when = [match.courtName, match.start].filter((part) => part).join(" ");
  const sides = `${match.side1} vs ${match.side2}`;
  return when ? `${when}, ${sides}` : sides;
}

/** null si se puede cerrar. Si no, el motivo: partidos sin resultado o resultados que no llegan a la meta. */
export function americanoFinishError(pointsTarget: number, matches: FinishCheckMatch[]): string | null {
  if (matches.length === 0) return "No hay partidos cargados. Generá el fixture antes de finalizar.";
  const pending = matches.filter((match) => match.points1 == null || match.points2 == null);
  if (pending.length > 0) {
    const listed = pending.slice(0, 3).map(finishMatchLabel).join("; ");
    const rest = pending.length > 3 ? ` y ${pending.length - 3} más` : "";
    const noun = pending.length === 1 ? "partido" : "partidos";
    return `Faltan resultados en ${pending.length} ${noun}: ${listed}${rest}.`;
  }
  for (const match of matches) {
    const scoreError = validateAmericanoScore(pointsTarget, match.points1 ?? -1, match.points2 ?? -1);
    if (scoreError) return `${finishMatchLabel(match)}: ${scoreError}`;
  }
  return null;
}

/** El partido termina cuando una pareja llega a la meta y la otra queda por debajo. Sin empates ni diferencia mínima. */
export function validateAmericanoScore(target: number, home: number, away: number): string | null {
  const targetError = validatePointsTarget(target);
  if (targetError) return targetError;
  if (!Number.isInteger(home) || !Number.isInteger(away) || home < 0 || away < 0) {
    return "Los puntos tienen que ser enteros, cero o más.";
  }
  if (home > target || away > target) return "Ninguna pareja puede superar los puntos a alcanzar.";
  if (home === target && away === target) return "No se permiten empates.";
  if (home === target && away < target) return null;
  if (away === target && home < target) return null;
  return "Una pareja tiene que llegar a los puntos a alcanzar y la otra quedar por debajo.";
}

export type FinishedScore = {
  side1Ids: number[];
  side2Ids: number[];
  side1Points: number;
  side2Points: number;
};

export function standingsFromScores(participantIds: number[], scores: FinishedScore[]): StandingRow[] {
  const rows = new Map<number, StandingRow>();
  for (const id of participantIds) {
    rows.set(id, {
      id,
      played: 0,
      wins: 0,
      losses: 0,
      pointsFor: 0,
      pointsAgainst: 0,
      diff: 0,
      position: 0,
    });
  }
  for (const score of scores) {
    const homeWon = score.side1Points > score.side2Points;
    apply(rows, score.side1Ids, score.side1Points, score.side2Points, homeWon);
    apply(rows, score.side2Ids, score.side2Points, score.side1Points, !homeWon);
  }
  const ranked = Array.from(rows.values());
  ranked.sort(compareStanding);
  let position = 0;
  for (let index = 0; index < ranked.length; index += 1) {
    const previous = ranked[index - 1];
    if (!previous || compareStanding(previous, ranked[index]) !== 0) position = index + 1;
    ranked[index].position = position;
  }
  return ranked;
}

function apply(rows: Map<number, StandingRow>, ids: number[], scored: number, conceded: number, won: boolean) {
  for (const id of ids) {
    const row = rows.get(id);
    if (!row) continue;
    row.played += 1;
    row.pointsFor += scored;
    row.pointsAgainst += conceded;
    row.diff = row.pointsFor - row.pointsAgainst;
    if (won) row.wins += 1;
    else row.losses += 1;
  }
}

function compareStanding(left: StandingRow, right: StandingRow): number {
  if (right.pointsFor !== left.pointsFor) return right.pointsFor - left.pointsFor;
  if (right.wins !== left.wins) return right.wins - left.wins;
  return right.diff - left.diff;
}

export function matchSides(match: PlannedMatch): { side1Ids: number[]; side2Ids: number[] } {
  return {
    side1Ids: match.side1.teamId != null ? [match.side1.teamId] : [...match.side1.playerIds],
    side2Ids: match.side2.teamId != null ? [match.side2.teamId] : [...match.side2.playerIds],
  };
}
