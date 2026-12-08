import { describe, expect, it } from "vitest";
import { formatPlayedSetsScore } from "@/lib/match-score-display";

describe("formatPlayedSetsScore", () => {
  it("muestra solo el set disputado en minitorneo", () => {
    expect(
      formatPlayedSetsScore({
        set1_team1_games: 6,
        set1_team2_games: 4,
        set2_team1_games: null,
        set2_team2_games: null,
        set3_team1_games: null,
        set3_team2_games: null,
      })
    ).toBe("6-4");
  });

  it("incluye sets 2 y 3 cuando existen", () => {
    expect(
      formatPlayedSetsScore(
        {
          set1_team1_games: 6,
          set1_team2_games: 4,
          set2_team1_games: 3,
          set2_team2_games: 6,
          set3_team1_games: 7,
          set3_team2_games: 5,
          super_tiebreak_team1_points: null,
          super_tiebreak_team2_points: null,
        },
        " | "
      )
    ).toBe("6-4 | 3-6 | 7-5");
  });
});
