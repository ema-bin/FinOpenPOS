import { describe, expect, it } from "vitest";
import { durationMinutes, formatDuration, suggestedMatchMinutes } from "@/lib/americano/estimate";
import { analyzeFixture, findCourtConflicts, generateFixture, scheduleMatches } from "@/lib/americano/fixture";
import { requireAmericanoSchedule } from "@/lib/americano/schedule";
import { americanoFinishError, standingsFromScores, validateAmericanoScore } from "@/lib/americano/standings";
import type { FixedPair } from "@/lib/americano/types";

const players = (count: number) => Array.from({ length: count }, (_, index) => index + 1);

function individual(count: number, rounds: number | null, courts = 2) {
  return generateFixture("americano_individual", {
    players: players(count),
    pairs: [],
    men: [],
    women: [],
    rounds,
    courts,
  });
}

describe("americano individual", () => {
  it("con 8 jugadores cada uno comparte pareja una sola vez", () => {
    const plan = individual(8, null, 2);
    expect(plan.blocked).toBeNull();
    expect(plan.matches).toHaveLength(14);
    expect(new Set(plan.matches.map((match) => match.round)).size).toBe(7);
    const quality = analyzeFixture("americano_individual", players(8), plan.matches, 2);
    expect(quality.repeatedPartners).toBe(0);
    expect(quality.waves).toBe(7);
    expect(Object.values(quality.matchesPerParticipant).every((value) => value === 7)).toBe(true);
    expect(Object.values(quality.byesPerParticipant).every((value) => value === 0)).toBe(true);
    for (const match of plan.matches) {
      const ids = [...match.side1.playerIds, ...match.side2.playerIds];
      expect(new Set(ids).size).toBe(4);
    }
  });

  it.each([4, 5, 6, 7, 8, 9, 10, 12, 16])("arma un fixture válido con %i jugadores", (count) => {
    const plan = individual(count, null, count >= 12 ? 3 : 2);
    expect(plan.blocked).toBeNull();
    expect(plan.matches.length).toBeGreaterThan(0);
    const quality = analyzeFixture("americano_individual", players(count), plan.matches, 2);
    const played = Object.values(quality.matchesPerParticipant);
    expect(Math.max(...played) - Math.min(...played)).toBeLessThanOrEqual(1);
    const rounds = new Map<number, number[]>();
    for (const match of plan.matches) {
      const ids = [...match.side1.playerIds, ...match.side2.playerIds];
      expect(new Set(ids).size).toBe(4);
      rounds.set(match.round, [...(rounds.get(match.round) ?? []), ...ids]);
    }
    for (const ids of rounds.values()) expect(new Set(ids).size).toBe(ids.length);
  });

  it("acepta una cantidad corta de rondas", () => {
    const plan = individual(8, 3, 2);
    expect(new Set(plan.matches.map((match) => match.round)).size).toBe(3);
    expect(analyzeFixture("americano_individual", players(8), plan.matches, 2).repeatedPartners).toBe(0);
  });

  it("con 5 jugadores reparte un descanso por ronda", () => {
    const plan = individual(5, null, 1);
    const quality = analyzeFixture("americano_individual", players(5), plan.matches, 1);
    expect(Object.values(quality.byesPerParticipant).every((value) => value === 1)).toBe(true);
    expect(Object.values(quality.matchesPerParticipant).every((value) => value === 4)).toBe(true);
  });
});

describe("americano de parejas", () => {
  const pairs = (count: number): FixedPair[] =>
    Array.from({ length: count }, (_, index) => ({
      teamId: index + 1,
      playerIds: [index * 2 + 1, index * 2 + 2] as [number, number],
    }));

  it("hace todos contra todos con cantidad par e impar", () => {
    for (const count of [3, 4]) {
      const plan = generateFixture("americano_pairs", {
        players: [],
        pairs: pairs(count),
        men: [],
        women: [],
        rounds: null,
        courts: 2,
      });
      expect(plan.blocked).toBeNull();
      const quality = analyzeFixture("americano_pairs", pairs(count).map((pair) => pair.teamId), plan.matches, 2);
      expect(quality.repeatedOpponents).toBe(0);
      const played = Object.values(quality.matchesPerParticipant);
      expect(Math.max(...played) - Math.min(...played)).toBeLessThanOrEqual(1);
    }
  });

  it("limita las rondas sin repetir rivales", () => {
    const plan = generateFixture("americano_pairs", {
      players: [],
      pairs: pairs(4),
      men: [],
      women: [],
      rounds: 2,
      courts: 1,
    });
    expect(new Set(plan.matches.map((match) => match.round)).size).toBe(2);
    expect(analyzeFixture("americano_pairs", [1, 2, 3, 4], plan.matches, 1).repeatedOpponents).toBe(0);
  });
});

describe("americano mixto", () => {
  it("con 4 y 4 cada hombre juega una vez con cada mujer", () => {
    const men = [1, 2, 3, 4];
    const women = [5, 6, 7, 8];
    const plan = generateFixture("americano_mixed", {
      players: [],
      pairs: [],
      men,
      women,
      rounds: null,
      courts: 2,
    });
    expect(plan.matches).toHaveLength(8);
    expect(new Set(plan.matches.map((match) => match.round)).size).toBe(4);
    const partners = new Set<string>();
    for (const match of plan.matches) {
      for (const side of [match.side1.playerIds, match.side2.playerIds]) {
        const [a, b] = side;
        expect((a <= 4 && b >= 5) || (b <= 4 && a >= 5)).toBe(true);
        partners.add(a < b ? `${a}:${b}` : `${b}:${a}`);
      }
    }
    expect(partners.size).toBe(16);
  });

  it("avisa el desbalance y no arma parejas que no sean mixtas", () => {
    const plan = generateFixture("americano_mixed", {
      players: [],
      pairs: [],
      men: [1, 2, 3, 4, 5],
      women: [6, 7, 8, 9],
      rounds: null,
      courts: 2,
    });
    expect(plan.blocked).toBeNull();
    expect(plan.warnings.some((warning) => warning.includes("hombres"))).toBe(true);
    for (const match of plan.matches) {
      for (const side of [match.side1.playerIds, match.side2.playerIds]) {
        const men = side.filter((id) => id <= 5).length;
        expect(men).toBe(1);
      }
    }
  });

  it("no genera partidos si falta un género", () => {
    const plan = generateFixture("americano_mixed", {
      players: [],
      pairs: [],
      men: [1],
      women: [2, 3, 4],
      rounds: null,
      courts: 1,
    });
    expect(plan.matches).toHaveLength(0);
    expect(plan.blocked).toMatch(/2 hombres/);
  });
});

describe("puntuación y duración", () => {
  it("sugiere la duración según los puntos", () => {
    expect(suggestedMatchMinutes(11)).toBe(10);
    expect(suggestedMatchMinutes(15)).toBe(15);
    expect(suggestedMatchMinutes(21)).toBe(20);
    expect(suggestedMatchMinutes(16)).toBeGreaterThan(15);
    expect(suggestedMatchMinutes(16)).toBeLessThan(20);
  });

  it("estima 2 h 03 min para el ejemplo de 8 jugadores", () => {
    const plan = individual(8, null, 2);
    const scheduled = scheduleMatches(plan.matches, [10, 11], "2026-12-07", "19:00", 15, 3);
    const waves = new Set(scheduled.map((match) => match.wave)).size;
    expect(waves).toBe(7);
    expect(formatDuration(durationMinutes(waves, 15, 3))).toBe("2 h 03 min");
    expect(scheduled[0].start).toBe("19:00");
    expect(scheduled[scheduled.length - 1].end).toBe("21:03");
    const seen = new Map<string, Set<number>>();
    for (const match of scheduled) {
      const key = `${match.wave}:${match.courtId}`;
      expect(seen.has(key)).toBe(false);
      seen.set(key, new Set());
      const playersInWave = seen.get(`wave:${match.wave}`) ?? new Set<number>();
      for (const id of [...match.side1.playerIds, ...match.side2.playerIds]) {
        expect(playersInWave.has(id)).toBe(false);
        playersInWave.add(id);
      }
      seen.set(`wave:${match.wave}`, playersInWave);
    }
  });

  it("rechaza empates y resultados que no llegan a la meta", () => {
    expect(validateAmericanoScore(15, 15, 8)).toBeNull();
    expect(validateAmericanoScore(15, 15, 14)).toBeNull();
    expect(validateAmericanoScore(15, 0, 15)).toBeNull();
    expect(validateAmericanoScore(15, 12, 15)).toBeNull();
    expect(validateAmericanoScore(15, 15, 15)).toMatch(/empate/i);
    expect(validateAmericanoScore(15, 12, 10)).toMatch(/llegar/);
    expect(validateAmericanoScore(15, 16, 12)).toMatch(/superar/);
    expect(validateAmericanoScore(18, 18, 7)).toBeNull();
  });

  it("no deja finalizar si falta un resultado o no llega a la meta", () => {
    const played = { courtName: "C1", start: "19:52", side1: "Ana / Bea", side2: "Caro / Dani", points1: 11, points2: 7 };
    const pending = { ...played, start: "20:05", points1: null, points2: null };
    expect(americanoFinishError(11, [])).toMatch(/partidos cargados/i);
    expect(americanoFinishError(11, [played])).toBeNull();
    expect(americanoFinishError(11, [played, pending])).toBe("Falta el resultado de un partido.");
    expect(americanoFinishError(11, [{ ...played, points1: 9, points2: 8 }])).toMatch(/puntos del torneo/);
  });

  it("suma los puntos a cada jugador y no duplica al recalcular", () => {
    const once = standingsFromScores([1, 2, 3, 4], [{
      side1Ids: [1, 2],
      side2Ids: [3, 4],
      side1Points: 15,
      side2Points: 9,
    }]);
    expect(once.find((row) => row.id === 1)).toMatchObject({ pointsFor: 15, wins: 1, played: 1, position: 1 });
    expect(once.find((row) => row.id === 3)).toMatchObject({ pointsFor: 9, losses: 1, position: 3 });
    const edited = standingsFromScores([1, 2, 3, 4], [{
      side1Ids: [1, 2],
      side2Ids: [3, 4],
      side1Points: 8,
      side2Points: 15,
    }]);
    expect(edited.find((row) => row.id === 1)?.pointsFor).toBe(8);
    expect(edited.find((row) => row.id === 3)?.wins).toBe(1);
  });

  it("marca un conflicto de cancha sin tocar la otra actividad", () => {
    const conflicts = findCourtConflicts(
      [{ courtId: 1, start: "19:00", end: "19:15" }],
      [{ courtId: 1, start: "19:10", end: "20:00", label: "Turno" }],
    );
    expect(conflicts).toHaveLength(1);
    expect(findCourtConflicts(
      [{ courtId: 1, start: "19:00", end: "19:15" }],
      [{ courtId: 2, start: "19:00", end: "19:15", label: "Clase" }],
    )).toHaveLength(0);
  });
});

describe("horario del americano", () => {
  it("exige fecha y hora para ocupar turnos", () => {
    expect(requireAmericanoSchedule("", "19:00").ok).toBe(false);
    expect(requireAmericanoSchedule("2026-12-08", "").ok).toBe(false);
    expect(requireAmericanoSchedule("2026-12-08", "19:00")).toEqual({
      ok: true,
      date: "2026-12-08",
      time: "19:00",
    });
  });
});
