/** Texto de marcador con solo los sets disputados (sirve para estándar y minitorneo). */
export function formatPlayedSetsScore(match: {
  set1_team1_games: number | null;
  set1_team2_games: number | null;
  set2_team1_games: number | null;
  set2_team2_games: number | null;
  set3_team1_games: number | null;
  set3_team2_games: number | null;
  super_tiebreak_team1_points?: number | null;
  super_tiebreak_team2_points?: number | null;
}, separator = " · "): string | null {
  if (match.set1_team1_games === null || match.set1_team2_games === null) return null;
  const parts = [`${match.set1_team1_games}-${match.set1_team2_games}`];
  if (match.set2_team1_games !== null && match.set2_team2_games !== null) {
    parts.push(`${match.set2_team1_games}-${match.set2_team2_games}`);
  }
  if (match.set3_team1_games !== null && match.set3_team2_games !== null) {
    parts.push(`${match.set3_team1_games}-${match.set3_team2_games}`);
  }
  let score = parts.join(separator);
  if (
    match.super_tiebreak_team1_points != null &&
    match.super_tiebreak_team2_points != null
  ) {
    score += ` (${match.super_tiebreak_team1_points}-${match.super_tiebreak_team2_points})`;
  }
  return score;
}
