import {
  isPlayerEligibleForRankingCategory,
  resolvePlayerCategoryIdForRanking,
} from "@/lib/tournament-category-eligibility";

export type RankingCategoryMeta = { display_order: number; type: "libre" | "damas"; name: string };

export type RankingPlayer = {
  id: number;
  first_name: string;
  last_name: string;
  category_id: number | null;
  female_category_id: number | null;
};

export type RankingTotals = { player_id: number; total_points: number; tournaments_played: number };

export type CategoryRankingRow = RankingTotals & {
  position: number;
  first_name: string;
  last_name: string;
};

/** Suma los puntos por jugador, de mayor a menor. */
export function sumPointsByPlayer(rows: Array<{ player_id: number; points: number }>): RankingTotals[] {
  const byPlayer = new Map<number, RankingTotals>();
  for (const row of rows) {
    const current = byPlayer.get(row.player_id) ?? {
      player_id: row.player_id,
      total_points: 0,
      tournaments_played: 0,
    };
    current.total_points += row.points;
    current.tournaments_played += 1;
    byPlayer.set(row.player_id, current);
  }
  return Array.from(byPlayer.values()).sort((a, b) => b.total_points - a.total_points);
}

/**
 * Ranking de una categoría. Lo jugado en la categoría inmediata inferior suma la mitad,
 * solo para quien hoy pertenece a esta categoría.
 */
export function buildCategoryRanking(input: {
  categoryId: number;
  category: RankingCategoryMeta;
  ranking: RankingTotals[];
  lowerRanking: RankingTotals[];
  players: RankingPlayer[];
  categoryMetaById: Map<number, RankingCategoryMeta>;
}): CategoryRankingRow[] {
  const { categoryId, category, categoryMetaById } = input;
  const playerMap = new Map(input.players.map((player) => [player.id, player]));
  const merged = new Map<number, { total_points: number; tournaments_played: number }>();

  const add = (row: RankingTotals, fromLower: boolean) => {
    const player = playerMap.get(row.player_id);
    if (!player) return;
    const playerCategoryId = resolvePlayerCategoryIdForRanking(player, category.type, categoryMetaById);
    const playerCategory = playerCategoryId ? categoryMetaById.get(playerCategoryId) : undefined;
    if (!isPlayerEligibleForRankingCategory(playerCategory, category)) return;
    if (fromLower && playerCategoryId !== categoryId) return;

    const factor = fromLower ? 0.5 : 1;
    const current = merged.get(row.player_id) ?? { total_points: 0, tournaments_played: 0 };
    current.total_points += row.total_points * factor;
    current.tournaments_played += row.tournaments_played * factor;
    merged.set(row.player_id, current);
  };

  for (const row of input.ranking) add(row, false);
  for (const row of input.lowerRanking) add(row, true);

  return Array.from(merged.entries())
    .map(([player_id, stats]) => ({ player_id, ...stats }))
    .sort((a, b) => b.total_points - a.total_points)
    .map((row, index) => ({
      position: index + 1,
      player_id: row.player_id,
      first_name: playerMap.get(row.player_id)?.first_name ?? "",
      last_name: playerMap.get(row.player_id)?.last_name ?? "",
      total_points: row.total_points,
      tournaments_played: row.tournaments_played,
    }));
}
