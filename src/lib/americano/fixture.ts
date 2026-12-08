import type {
  AmericanoFormat,
  CourtConflict,
  FixedPair,
  FixturePlan,
  PlannedMatch,
  QualityReport,
  ScheduledMatch,
} from "@/lib/americano/types";

const PAIR_SPLITS: Array<[[number, number], [number, number]]> = [
  [[0, 1], [2, 3]],
  [[0, 2], [1, 3]],
  [[0, 3], [1, 2]],
];

export function autoRoundCount(format: AmericanoFormat, input: FixtureInput): number {
  if (format === "americano_pairs") {
    const count = input.pairs.length;
    if (count < 2) return 0;
    return count % 2 === 0 ? count - 1 : count;
  }
  if (format === "americano_mixed") {
    if (input.men.length < 2 || input.women.length < 2) return 0;
    return Math.max(input.men.length, input.women.length);
  }
  const count = input.players.length;
  if (count < 4) return 0;
  return count % 4 === 0 ? count - 1 : count;
}

export type FixtureInput = {
  players: number[];
  pairs: FixedPair[];
  men: number[];
  women: number[];
  rounds: number | null;
  courts: number;
};

export function generateFixture(format: AmericanoFormat, input: FixtureInput): FixturePlan {
  if (format === "americano_pairs") return generatePairs(input.pairs, input.rounds);
  if (format === "americano_mixed") return generateMixed(input.men, input.women, input.rounds);
  return generateIndividual(input.players, input.rounds, Math.max(1, input.courts || 1));
}

export function scheduleMatches(
  matches: PlannedMatch[],
  courtIds: number[],
  date: string,
  startTime: string,
  matchMinutes: number,
  transitionMinutes: number,
): ScheduledMatch[] {
  const courts = courtIds.filter((id) => Number.isInteger(id) && id > 0);
  if (courts.length === 0 || matches.length === 0) return [];
  const byRound = new Map<number, PlannedMatch[]>();
  for (const match of matches) {
    const list = byRound.get(match.round) ?? [];
    list.push(match);
    byRound.set(match.round, list);
  }
  const rounds = Array.from(byRound.keys()).sort((a, b) => a - b);
  const transition = Math.max(0, transitionMinutes);
  const span = Math.max(1, matchMinutes);
  let wave = 0;
  const scheduled: ScheduledMatch[] = [];
  for (const round of rounds) {
    const list = byRound.get(round) ?? [];
    for (let index = 0; index < list.length; index += courts.length) {
      wave += 1;
      const slice = list.slice(index, index + courts.length);
      const offset = (wave - 1) * (span + transition);
      slice.forEach((match, courtIndex) => {
        scheduled.push({
          ...match,
          wave,
          courtId: courts[courtIndex],
          date,
          start: minutesToClock(clockToMinutes(startTime) + offset),
          end: minutesToClock(clockToMinutes(startTime) + offset + span),
        });
      });
    }
  }
  return scheduled;
}

export function findCourtConflicts(
  scheduled: Array<{ courtId: number; start: string; end: string }>,
  busy: CourtConflict[],
): CourtConflict[] {
  const found: CourtConflict[] = [];
  for (const match of scheduled) {
    for (const block of busy) {
      if (block.courtId !== match.courtId) continue;
      if (rangesOverlap(match.start, match.end, block.start, block.end)) found.push(block);
    }
  }
  return found;
}

export function analyzeFixture(
  format: AmericanoFormat,
  participantIds: number[],
  matches: PlannedMatch[],
  courtCount: number,
): QualityReport {
  const matchesPerParticipant: Record<number, number> = {};
  const byesPerParticipant: Record<number, number> = {};
  const uniquePartners: Record<number, number> = {};
  const uniqueOpponents: Record<number, number> = {};
  const partnerCounts = new Map<string, number>();
  const opponentCounts = new Map<string, number>();
  for (const id of participantIds) {
    matchesPerParticipant[id] = 0;
    byesPerParticipant[id] = 0;
    uniquePartners[id] = 0;
    uniqueOpponents[id] = 0;
  }
  const rounds = Array.from(new Set(matches.map((match) => match.round)));
  for (const round of rounds) {
    const playing = new Set<number>();
    for (const match of matches.filter((item) => item.round === round)) {
      for (const id of participantsIn(format, match)) playing.add(id);
    }
    for (const id of participantIds) {
      if (!playing.has(id)) byesPerParticipant[id] += 1;
    }
  }
  let repeatedPartners = 0;
  let repeatedOpponents = 0;
  for (const match of matches) {
    for (const id of participantsIn(format, match)) matchesPerParticipant[id] += 1;
    if (format !== "americano_pairs") {
      for (const key of pairKeys(match.side1.playerIds[0], match.side1.playerIds[1])) count(partnerCounts, key);
      for (const key of pairKeys(match.side2.playerIds[0], match.side2.playerIds[1])) count(partnerCounts, key);
      for (const home of match.side1.playerIds) {
        for (const away of match.side2.playerIds) count(opponentCounts, pairKey(home, away));
      }
    } else {
      count(opponentCounts, pairKey(match.side1.teamId ?? 0, match.side2.teamId ?? 0));
    }
  }
  for (const [key, times] of Array.from(partnerCounts)) {
    const [left, right] = key.split(":").map(Number);
    if (uniquePartners[left] != null) uniquePartners[left] += 1;
    if (uniquePartners[right] != null) uniquePartners[right] += 1;
    if (times > 1) repeatedPartners += times - 1;
  }
  for (const [key, times] of Array.from(opponentCounts)) {
    const [left, right] = key.split(":").map(Number);
    if (uniqueOpponents[left] != null) uniqueOpponents[left] += 1;
    if (uniqueOpponents[right] != null) uniqueOpponents[right] += 1;
    if (times > 1) repeatedOpponents += times - 1;
  }
  const waves = waveCount(matches, Math.max(1, courtCount));
  const warnings: string[] = [];
  const played = participantIds.map((id) => matchesPerParticipant[id] ?? 0);
  if (played.length > 0 && Math.max(...played) !== Math.min(...played)) {
    warnings.push("No todos disputan la misma cantidad de partidos. La clasificación por puntos acumulados puede quedar desigual.");
  }
  if (repeatedPartners > 0 && format !== "americano_pairs") {
    warnings.push("Algunos compañeros se repiten. No alcanzaban combinaciones nuevas para todas las rondas.");
  }
  if (repeatedOpponents > 0 && format === "americano_pairs") {
    warnings.push("Hay parejas que se enfrentan más de una vez.");
  }
  return {
    matchesPerParticipant,
    byesPerParticipant,
    uniquePartners,
    repeatedPartners,
    uniqueOpponents,
    repeatedOpponents,
    waves,
    warnings,
  };
}

export function validateManualMatch(
  format: AmericanoFormat,
  match: PlannedMatch,
  players: Map<number, "male" | "female" | "unknown">,
  registeredPairs: FixedPair[],
): string | null {
  const ids = [...match.side1.playerIds, ...match.side2.playerIds];
  if (new Set(ids).size !== 4) return "Un partido necesita cuatro jugadores distintos.";
  if (format === "americano_mixed") {
    for (const side of [match.side1.playerIds, match.side2.playerIds]) {
      const genders = side.map((id) => players.get(id) ?? "unknown");
      if (!(genders.includes("male") && genders.includes("female"))) {
        return "Cada pareja del americano mixto tiene que ser un hombre y una mujer.";
      }
    }
  }
  if (format === "americano_pairs") {
    const known = new Map(registeredPairs.map((pair) => [pairKey(pair.playerIds[0], pair.playerIds[1]), pair.teamId]));
    for (const side of [match.side1, match.side2]) {
      const teamId = known.get(pairKey(side.playerIds[0], side.playerIds[1]));
      if (teamId == null || teamId !== side.teamId) return "En parejas fijas no se pueden cambiar los compañeros.";
    }
  }
  return null;
}

function generateIndividual(players: number[], requested: number | null, courts: number): FixturePlan {
  const ids = unique(players);
  if (ids.length < 4) return { matches: [], warnings: [], blocked: "Hacen falta al menos 4 jugadores." };
  const full = autoRoundCount("americano_individual", { players: ids, pairs: [], men: [], women: [], rounds: null, courts });
  const rounds = resolveRounds(requested, full);
  const warnings: string[] = [];
  if (requested != null && requested > full) {
    warnings.push(`Con ${ids.length} jugadores el americano completo tiene ${full} rondas. Se generan esas.`);
  }
  let matches = ids.length % 4 === 0 ? circleIndividual(ids, rounds) : [];
  if (matches.length === 0 || partnerRepeats(matches) > 0) {
    matches = searchIndividual(ids, rounds);
  }
  if (ids.length % 4 !== 0) {
    warnings.push("La cantidad de jugadores no es múltiplo de 4. En cada ronda hay descansos.");
  }
  if (partnerRepeats(matches) > 0) {
    warnings.push("No se pudo evitar que algunos compañeros se repitan.");
  }
  return { matches, warnings, blocked: null };
}

function generatePairs(pairs: FixedPair[], requested: number | null): FixturePlan {
  if (pairs.length < 2) return { matches: [], warnings: [], blocked: "Hacen falta al menos 2 parejas." };
  const full = pairs.length % 2 === 0 ? pairs.length - 1 : pairs.length;
  const rounds = resolveRounds(requested, full);
  const warnings: string[] = [];
  if (requested != null && requested > full) {
    warnings.push(`El todos contra todos tiene ${full} rondas. Se generan esas.`);
  }
  if (pairs.length % 2 === 1) warnings.push("La cantidad de parejas es impar. En cada ronda descansa una.");
  const matches = circlePairs(pairs, rounds);
  if (opponentRepeats(matches) > 0) warnings.push("Hay enfrentamientos repetidos.");
  return { matches, warnings, blocked: null };
}

function generateMixed(men: number[], women: number[], requested: number | null): FixturePlan {
  const male = unique(men);
  const female = unique(women);
  if (male.length < 2 || female.length < 2) {
    return { matches: [], warnings: [], blocked: "Hacen falta al menos 2 hombres y 2 mujeres." };
  }
  const full = Math.max(male.length, female.length);
  const rounds = resolveRounds(requested, full);
  const warnings: string[] = [];
  if (male.length !== female.length) {
    warnings.push(`Hay ${male.length} hombres y ${female.length} mujeres. Los descansos no van a ser iguales para todos.`);
  }
  if (requested != null && requested > full) {
    warnings.push(`Las combinaciones mixtas completas salen en ${full} rondas. A partir de ahí se repiten compañeros.`);
  }
  const matches: PlannedMatch[] = [];
  const tables = Math.min(Math.floor(male.length / 2), Math.floor(female.length / 2));
  for (let round = 0; round < rounds; round += 1) {
    const menOn = rotate(male, round).slice(0, tables * 2);
    const womenOn = rotate(female, round).slice(0, tables * 2);
    const couples = menOn.map((man, index) => ({
      man,
      woman: womenOn[(index + round) % womenOn.length],
    }));
    const ordered = rotate(couples, round % Math.max(1, couples.length));
    for (let index = 0; index + 1 < ordered.length; index += 2) {
      const home = ordered[index];
      const away = ordered[index + 1];
      matches.push({
        round: round + 1,
        side1: { playerIds: [home.man, home.woman], teamId: null },
        side2: { playerIds: [away.man, away.woman], teamId: null },
      });
    }
  }
  if (partnerRepeats(matches) > 0 && rounds <= full) {
    warnings.push("Con esta cantidad de hombres y mujeres no se puede emparejar a todos una sola vez.");
  }
  return { matches, warnings, blocked: null };
}

function circleIndividual(ids: number[], rounds: number): PlannedMatch[] {
  const matches: PlannedMatch[] = [];
  for (let round = 0; round < rounds; round += 1) {
    const sequence = [ids[0], ...rotate(ids.slice(1), round)];
    for (let index = 0; index < sequence.length; index += 4) {
      const group = sequence.slice(index, index + 4);
      if (group.length < 4) continue;
      const split = bestSplit(group, new Map());
      matches.push(matchFromSplit(round + 1, split));
    }
  }
  return matches;
}

function searchIndividual(ids: number[], rounds: number): PlannedMatch[] {
  let best: PlannedMatch[] = [];
  let bestScore = Number.POSITIVE_INFINITY;
  const seeds = Math.min(ids.length, 12);
  for (let seed = 0; seed < seeds; seed += 1) {
    const built = greedyIndividual(ids, rounds, seed);
    const score = scheduleScore(ids, built);
    if (score < bestScore) {
      best = built;
      bestScore = score;
    }
  }
  return best;
}

function greedyIndividual(ids: number[], rounds: number, seed: number): PlannedMatch[] {
  const partnerCounts = new Map<string, number>();
  const byeCount = new Map<number, number>(ids.map((id) => [id, 0]));
  const played = new Map<number, number>(ids.map((id) => [id, 0]));
  let lastBye = new Set<number>();
  const matches: PlannedMatch[] = [];
  const sitOut = ids.length % 4;
  for (let round = 0; round < rounds; round += 1) {
    const byeOrder = [...ids].sort((left, right) => {
      const byeDelta = (byeCount.get(left) ?? 0) - (byeCount.get(right) ?? 0);
      if (byeDelta !== 0) return byeDelta;
      const leftRepeat = lastBye.has(left) ? 1 : 0;
      const rightRepeat = lastBye.has(right) ? 1 : 0;
      if (leftRepeat !== rightRepeat) return leftRepeat - rightRepeat;
      const playedDelta = (played.get(right) ?? 0) - (played.get(left) ?? 0);
      if (playedDelta !== 0) return playedDelta;
      return left - right;
    });
    const byes = new Set(byeOrder.slice(0, sitOut));
    let active = ids.filter((id) => !byes.has(id));
    active = rotate([...active].sort((left, right) => (played.get(left) ?? 0) - (played.get(right) ?? 0) || left - right), seed);
    while (active.length >= 4) {
      const anchor = active[0];
      const rest = active.slice(1);
      const chosen = pickThree(anchor, rest, partnerCounts);
      const group = [anchor, ...chosen];
      const split = bestSplit(group, partnerCounts);
      matches.push(matchFromSplit(round + 1, split));
      rememberPartners(split, partnerCounts);
      for (const id of group) played.set(id, (played.get(id) ?? 0) + 1);
      const used = new Set(group);
      active = active.filter((id) => !used.has(id));
    }
    Array.from(byes).forEach((id) => byeCount.set(id, (byeCount.get(id) ?? 0) + 1));
    lastBye = byes;
  }
  return matches;
}

function circlePairs(pairs: FixedPair[], rounds: number): PlannedMatch[] {
  const row: Array<FixedPair | null> = pairs.map((pair) => pair);
  if (row.length % 2 === 1) row.push(null);
  const size = row.length;
  let rotation = row.slice();
  const matches: PlannedMatch[] = [];
  for (let round = 0; round < rounds; round += 1) {
    for (let index = 0; index < size / 2; index += 1) {
      const home = rotation[index];
      const away = rotation[size - 1 - index];
      if (!home || !away) continue;
      matches.push({
        round: round + 1,
        side1: { playerIds: home.playerIds, teamId: home.teamId },
        side2: { playerIds: away.playerIds, teamId: away.teamId },
      });
    }
    const fixed = rotation[0];
    const rest = rotation.slice(1);
    const last = rest.pop() ?? null;
    rotation = [fixed, last, ...rest];
  }
  return matches;
}

function pickThree(anchor: number, rest: number[], partners: Map<string, number>): [number, number, number] {
  const ranked = [...rest].sort((left, right) => partnerCost(anchor, left, partners) - partnerCost(anchor, right, partners) || left - right);
  const pool = ranked.slice(0, Math.min(8, ranked.length));
  let best: [number, number, number] = [ranked[0], ranked[1], ranked[2]];
  let bestCost = Number.POSITIVE_INFINITY;
  for (let i = 0; i < pool.length; i += 1) {
    for (let j = i + 1; j < pool.length; j += 1) {
      for (let k = j + 1; k < pool.length; k += 1) {
        const group = [anchor, pool[i], pool[j], pool[k]];
        const cost = groupCost(group, partners);
        if (cost < bestCost) {
          bestCost = cost;
          best = [pool[i], pool[j], pool[k]];
        }
      }
    }
  }
  return best;
}

function bestSplit(group: number[], partners: Map<string, number>): [[number, number], [number, number]] {
  let best = PAIR_SPLITS[0];
  let bestCost = Number.POSITIVE_INFINITY;
  for (const split of PAIR_SPLITS) {
    const home = [group[split[0][0]], group[split[0][1]]] as [number, number];
    const away = [group[split[1][0]], group[split[1][1]]] as [number, number];
    const cost = partnerCost(home[0], home[1], partners) + partnerCost(away[0], away[1], partners);
    if (cost < bestCost) {
      bestCost = cost;
      best = [home, away];
    }
  }
  return best;
}

function matchFromSplit(round: number, split: [[number, number], [number, number]]): PlannedMatch {
  return {
    round,
    side1: { playerIds: split[0], teamId: null },
    side2: { playerIds: split[1], teamId: null },
  };
}

function rememberPartners(split: [[number, number], [number, number]], partners: Map<string, number>) {
  const match = matchFromSplit(0, split);
  count(partners, pairKey(match.side1.playerIds[0], match.side1.playerIds[1]));
  count(partners, pairKey(match.side2.playerIds[0], match.side2.playerIds[1]));
}

function groupCost(group: number[], partners: Map<string, number>): number {
  let cost = 0;
  for (let i = 0; i < group.length; i += 1) {
    for (let j = i + 1; j < group.length; j += 1) cost += partnerCost(group[i], group[j], partners);
  }
  return cost;
}

function partnerCost(left: number, right: number, partners: Map<string, number>): number {
  return partners.get(pairKey(left, right)) ?? 0;
}

function scheduleScore(ids: number[], matches: PlannedMatch[]): number {
  const report = analyzeFixture("americano_individual", ids, matches, 1);
  const played = Object.values(report.matchesPerParticipant);
  const byes = Object.values(report.byesPerParticipant);
  const spread = (values: number[]) => (values.length === 0 ? 0 : Math.max(...values) - Math.min(...values));
  return report.repeatedPartners * 1000 + report.repeatedOpponents * 5 + spread(played) * 100 + spread(byes) * 100 + consecutiveByes(ids, matches) * 200;
}

function consecutiveByes(ids: number[], matches: PlannedMatch[]): number {
  const rounds = Array.from(new Set(matches.map((match) => match.round))).sort((a, b) => a - b);
  const sat = new Map<number, boolean>();
  let repeats = 0;
  for (const round of rounds) {
    const playing = new Set<number>();
    for (const match of matches.filter((item) => item.round === round)) {
      playing.add(match.side1.playerIds[0]);
      playing.add(match.side1.playerIds[1]);
      playing.add(match.side2.playerIds[0]);
      playing.add(match.side2.playerIds[1]);
    }
    for (const id of ids) {
      const sits = !playing.has(id);
      if (sits && sat.get(id)) repeats += 1;
      sat.set(id, sits);
    }
  }
  return repeats;
}

function partnerRepeats(matches: PlannedMatch[]): number {
  const counts = new Map<string, number>();
  for (const match of matches) {
    count(counts, pairKey(match.side1.playerIds[0], match.side1.playerIds[1]));
    count(counts, pairKey(match.side2.playerIds[0], match.side2.playerIds[1]));
  }
  let repeats = 0;
  Array.from(counts.values()).forEach((times) => {
    if (times > 1) repeats += times - 1;
  });
  return repeats;
}

function opponentRepeats(matches: PlannedMatch[]): number {
  const counts = new Map<string, number>();
  for (const match of matches) count(counts, pairKey(match.side1.teamId ?? 0, match.side2.teamId ?? 0));
  let repeats = 0;
  Array.from(counts.values()).forEach((times) => {
    if (times > 1) repeats += times - 1;
  });
  return repeats;
}

function participantsIn(format: AmericanoFormat, match: PlannedMatch): number[] {
  if (format === "americano_pairs") return [match.side1.teamId ?? 0, match.side2.teamId ?? 0];
  return [...match.side1.playerIds, ...match.side2.playerIds];
}

function pairKeys(left: number, right: number): string[] {
  return [pairKey(left, right)];
}

function pairKey(left: number, right: number): string {
  return left < right ? `${left}:${right}` : `${right}:${left}`;
}

function count(map: Map<string, number>, key: string) {
  map.set(key, (map.get(key) ?? 0) + 1);
}

function waveCount(matches: PlannedMatch[], courts: number): number {
  const byRound = new Map<number, number>();
  for (const match of matches) byRound.set(match.round, (byRound.get(match.round) ?? 0) + 1);
  let waves = 0;
  Array.from(byRound.values()).forEach((countOfRound) => {
    waves += Math.ceil(countOfRound / courts);
  });
  return waves;
}

function resolveRounds(requested: number | null, full: number): number {
  if (requested == null) return full;
  if (!Number.isInteger(requested) || requested < 1) return full;
  return Math.min(requested, full);
}

function rotate<T>(values: T[], offset: number): T[] {
  if (values.length === 0) return [];
  const shift = ((offset % values.length) + values.length) % values.length;
  return [...values.slice(shift), ...values.slice(0, shift)];
}

function unique(values: number[]): number[] {
  return Array.from(new Set(values));
}

function clockToMinutes(value: string): number {
  const [hours, minutes] = value.slice(0, 5).split(":").map((part) => Number(part));
  return (Number.isFinite(hours) ? hours : 0) * 60 + (Number.isFinite(minutes) ? minutes : 0);
}

function minutesToClock(total: number): string {
  const wrapped = ((total % (24 * 60)) + 24 * 60) % (24 * 60);
  return `${String(Math.floor(wrapped / 60)).padStart(2, "0")}:${String(wrapped % 60).padStart(2, "0")}`;
}

export function rangesOverlap(startA: string, endA: string, startB: string, endB: string): boolean {
  return clockToMinutes(startA) < clockToMinutes(endB) && clockToMinutes(startB) < clockToMinutes(endA);
}
