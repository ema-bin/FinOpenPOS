import { describe, expect, it } from "vitest";
import { buildCategoryRanking, sumPointsByPlayer, type RankingCategoryMeta } from "@/lib/category-ranking";

const sixth: RankingCategoryMeta = { name: "6ta", type: "libre", display_order: 3 };
const seventh: RankingCategoryMeta = { name: "7ma", type: "libre", display_order: 2 };
const metaById = new Map([
  [6, sixth],
  [7, seventh],
]);

function player(id: number, categoryId: number) {
  return { id, first_name: `N${id}`, last_name: `A${id}`, category_id: categoryId, female_category_id: null };
}

describe("buildCategoryRanking", () => {
  it("suma la mitad de la categoría inferior solo a quien hoy es de esta categoría", () => {
    const rows = buildCategoryRanking({
      categoryId: 6,
      category: sixth,
      ranking: sumPointsByPlayer([
        { player_id: 1, points: 40 },
        { player_id: 2, points: 60 },
      ]),
      lowerRanking: sumPointsByPlayer([
        { player_id: 1, points: 100 },
        { player_id: 2, points: 100 },
      ]),
      players: [player(1, 6), player(2, 7)],
      categoryMetaById: metaById,
    });
    expect(rows.map((row) => [row.position, row.player_id, row.total_points, row.tournaments_played])).toEqual([
      [1, 1, 90, 1.5],
      [2, 2, 60, 1],
    ]);
  });

  it("deja afuera a quien ya subió de categoría", () => {
    const rows = buildCategoryRanking({
      categoryId: 7,
      category: seventh,
      ranking: sumPointsByPlayer([{ player_id: 1, points: 40 }]),
      lowerRanking: [],
      players: [player(1, 6)],
      categoryMetaById: metaById,
    });
    expect(rows).toEqual([]);
  });
});
