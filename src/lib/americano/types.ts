export const AMERICANO_FORMATS = [
  "americano_individual",
  "americano_pairs",
  "americano_mixed",
] as const;

export type AmericanoFormat = (typeof AMERICANO_FORMATS)[number];

export type AmericanoSide = {
  playerIds: [number, number];
  teamId: number | null;
};

export type PlannedMatch = {
  round: number;
  side1: AmericanoSide;
  side2: AmericanoSide;
};

export type FixedPair = {
  teamId: number;
  playerIds: [number, number];
};

export type FixturePlan = {
  matches: PlannedMatch[];
  warnings: string[];
  blocked: string | null;
};

export type ScheduledMatch = PlannedMatch & {
  wave: number;
  courtId: number;
  date: string;
  start: string;
  end: string;
};

export type CourtConflict = {
  courtId: number;
  start: string;
  end: string;
  label: string;
};

export type StandingRow = {
  id: number;
  played: number;
  wins: number;
  losses: number;
  pointsFor: number;
  pointsAgainst: number;
  diff: number;
  position: number;
};

export type AmericanoEntrant = {
  id: number;
  name: string;
  gender: "male" | "female" | "unknown";
  teamId: number | null;
  playerIds: number[];
  partnerName: string | null;
};

export type AmericanoSideView = {
  playerIds: number[];
  names: string[];
  teamId: number | null;
};

export type AmericanoMatchView = {
  id: number | null;
  round: number;
  wave: number;
  courtId: number | null;
  courtName: string | null;
  date: string | null;
  start: string | null;
  end: string | null;
  side1: AmericanoSideView;
  side2: AmericanoSideView;
  points1: number | null;
  points2: number | null;
  status: string;
};

export type DurationSnapshot = {
  rounds: number;
  matches: number;
  waves: number;
  minutes: number;
  label: string;
  endTime: string | null;
  matchesPerParticipant: string;
};

export type AmericanoView = {
  format: AmericanoFormat;
  formatLabel: string;
  status: string;
  pointsTarget: number;
  roundsMode: "auto" | "custom";
  rounds: number | null;
  autoRounds: number;
  transitionMinutes: number;
  matchMinutes: number;
  durationCustom: boolean;
  startDate: string | null;
  startTime: string | null;
  maxEntries: number | null;
  courtIds: number[];
  courts: Array<{ id: number; name: string }>;
  registrationFee: number;
  stale: boolean;
  entrants: AmericanoEntrant[];
  men: number;
  women: number;
  unknownGender: number;
  blocked: string | null;
  warnings: string[];
  conflicts: CourtConflict[];
  current: DurationSnapshot | null;
  full: DurationSnapshot | null;
  matches: AmericanoMatchView[];
  standings: Array<StandingRow & { name: string }>;
  standingsMen: Array<StandingRow & { name: string }>;
  standingsWomen: Array<StandingRow & { name: string }>;
  quality: QualityReport | null;
  availabilityNote: string;
};

export type AmericanoBoard = {
  name: string;
  formatLabel: string;
  pointsTarget: number;
  upcoming: Array<{ courtName: string; start: string; side1: string; side2: string }>;
  standings: Array<{ position: number; name: string; pointsFor: number }>;
};

export type QualityReport = {
  matchesPerParticipant: Record<number, number>;
  byesPerParticipant: Record<number, number>;
  uniquePartners: Record<number, number>;
  repeatedPartners: number;
  uniqueOpponents: Record<number, number>;
  repeatedOpponents: number;
  waves: number;
  warnings: string[];
};
