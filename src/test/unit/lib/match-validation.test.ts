import { describe, expect, it } from "vitest";
import { validateMatchSets, validateNormalSet } from "@/lib/match-validation";
import { setsToWinMatch } from "@/lib/tournament-format";

describe("setsToWinMatch", () => {
  it("minitorneo gana a 1 set; el resto a 2", () => {
    expect(setsToWinMatch("minitorneo")).toBe(1);
    expect(setsToWinMatch("standard")).toBe(2);
    expect(setsToWinMatch("master")).toBe(2);
    expect(setsToWinMatch(undefined)).toBe(2);
  });
});

describe("validateMatchSets — estándar (2 sets)", () => {
  it("acepta 2-0 sin tercer set", () => {
    const result = validateMatchSets(
      { team1: 6, team2: 4 },
      { team1: 6, team2: 3 },
      { team1: null, team2: null },
      false,
      2
    );
    expect(result.valid).toBe(true);
  });

  it("exige set 2", () => {
    const result = validateMatchSets(
      { team1: 6, team2: 4 },
      { team1: null, team2: null },
      { team1: null, team2: null },
      false,
      2
    );
    expect(result.valid).toBe(false);
  });
});

describe("validateMatchSets — minitorneo (1 set)", () => {
  it("acepta un set válido", () => {
    const result = validateMatchSets(
      { team1: 6, team2: 4 },
      { team1: null, team2: null },
      { team1: null, team2: null },
      false,
      1
    );
    expect(result.valid).toBe(true);
  });

  it("rechaza un segundo set cargado", () => {
    const result = validateMatchSets(
      { team1: 6, team2: 4 },
      { team1: 6, team2: 3 },
      { team1: null, team2: null },
      false,
      1
    );
    expect(result.valid).toBe(false);
    expect(result.error).toMatch(/un set/i);
  });

  it("reutiliza validación de set normal (tie-break 7-6)", () => {
    expect(validateNormalSet(7, 6).valid).toBe(true);
    const result = validateMatchSets(
      { team1: 7, team2: 6 },
      { team1: null, team2: null },
      { team1: null, team2: null },
      false,
      1
    );
    expect(result.valid).toBe(true);
  });

  it("rechaza set incompleto o inválido", () => {
    expect(
      validateMatchSets(
        { team1: 6, team2: 5 },
        { team1: null, team2: null },
        { team1: null, team2: null },
        false,
        1
      ).valid
    ).toBe(false);
    expect(
      validateMatchSets(
        { team1: null, team2: null },
        { team1: null, team2: null },
        { team1: null, team2: null },
        false,
        1
      ).valid
    ).toBe(false);
  });
});
