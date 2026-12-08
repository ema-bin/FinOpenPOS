// Database models for tournaments
// These types reflect the exact structure of the database tables

export type TournamentStatus =
  | "draft"
  | "schedule_review"
  | "in_progress"
  | "playoffs_ready"
  | "finished"
  | "cancelled";
export type MatchPhase = "group" | "playoff";
export type MatchStatus = "scheduled" | "in_progress" | "finished" | "cancelled";

export interface Tournament {
  id: number;
  user_uid: string;
  name: string;
  description: string | null;
  category_id: number | null;
  is_puntuable: boolean;
  is_grand_prix: boolean;
  is_category_specific: boolean;
  is_suma_13_damas: boolean;
  /** standard = formato de siempre. minitorneo = estándar a 1 set. master = 8 parejas. americano_* = americano. */
  format?: "standard" | "minitorneo" | "master" | "americano_individual" | "americano_pairs" | "americano_mixed";
  points_target?: number | null;
  americano_rounds?: number | null;
  transition_minutes?: number;
  start_time?: string | null;
  max_entries?: number | null;
  americano_fixture_stale?: boolean;
  americano_duration_custom?: boolean;
  start_date: string | null; // DATE
  end_date: string | null; // DATE
  status: TournamentStatus;
  has_super_tiebreak: boolean;
  /** Fase de grupos (minutos) */
  match_duration: number;
  /** Todos los partidos de playoffs —16avos, octavos, cuartos, etc.— (minutos) */
  match_duration_quarters_onwards: number;
  registration_fee: number;
  /** IDs de cancha para horarios de zona (cerrar inscripción / regenerar; slots × estas canchas). */
  group_schedule_court_ids?: number[] | null;
  /** URL pública del flier subido (Supabase Storage). */
  promo_flyer_url?: string | null;
  created_at: string; // TIMESTAMP
}

export interface TournamentTeam {
  id: number;
  tournament_id: number;
  user_uid: string;
  player1_id: number;
  player2_id: number;
  display_name: string | null;
  seed_number: number | null;
  notes: string | null;
  display_order: number;
  is_substitute: boolean;
  schedule_notes: string | null;
  schedule_restrictions_loaded: boolean;
  needs_same_day_close_matches: boolean;
}

export interface TournamentGroup {
  id: number;
  tournament_id: number;
  user_uid: string;
  name: string;
  group_order: number;
}

export interface TournamentGroupTeam {
  id: number;
  tournament_group_id: number;
  team_id: number;
  user_uid: string;
}

export interface TournamentMatch {
  id: number;
  tournament_id: number;
  user_uid: string;
  phase: MatchPhase;
  tournament_group_id: number | null;
  team1_id: number | null;
  team2_id: number | null;
  court_id: number | null;
  match_date: string | null; // DATE
  start_time: string | null; // TIME
  end_time: string | null; // TIME
  match_order: number | null;
  status: MatchStatus;
  set1_team1_games: number | null;
  set1_team2_games: number | null;
  set2_team1_games: number | null;
  set2_team2_games: number | null;
  set3_team1_games: number | null;
  set3_team2_games: number | null;
  super_tiebreak_team1_points: number | null;
  super_tiebreak_team2_points: number | null;
  team1_sets: number;
  team2_sets: number;
  team1_games_total: number;
  team2_games_total: number;
  photo_url: string | null;
}

export interface TournamentGroupStanding {
  id: number;
  tournament_group_id: number;
  team_id: number;
  position: number;
  matches_played: number;
  wins: number;
  losses: number;
  sets_won: number;
  sets_lost: number;
  games_won: number;
  games_lost: number;
}

export interface TournamentPlayoff {
  id: number;
  tournament_id: number;
  round: string;
  bracket_pos: number;
  source_team1: string | null;
  source_team2: string | null;
  match_id: number | null;
}

/** Slots disponibles para partidos de zona: fecha y horario. Se crean al crear el torneo. */
export interface TournamentGroupSlot {
  id: number;
  tournament_id: number;
  user_uid: string;
  slot_date: string; // DATE
  start_time: string; // TIME
  end_time: string; // TIME
  created_at: string;
}

// Input types for creating/updating entities
export interface CreateTournamentInput {
  name: string;
  description?: string | null;
  category_id?: number | null;
  is_puntuable?: boolean;
  is_grand_prix?: boolean;
  is_category_specific?: boolean;
  is_suma_13_damas?: boolean;
  format?: "standard" | "minitorneo" | "master" | "americano_individual" | "americano_pairs" | "americano_mixed";
  points_target?: number | null;
  americano_rounds?: number | null;
  transition_minutes?: number;
  start_time?: string | null;
  max_entries?: number | null;
  americano_duration_custom?: boolean;
  group_schedule_court_ids?: number[] | null;
  start_date?: string | null;
  end_date?: string | null;
  has_super_tiebreak?: boolean;
  match_duration?: number;
  match_duration_quarters_onwards?: number;
  registration_fee?: number;
}

export interface CreateTournamentGroupSlotInput {
  tournament_id: number;
  slot_date: string;
  start_time: string;
  end_time: string;
}

export interface CreateTournamentTeamInput {
  tournament_id: number;
  player1_id: number;
  player2_id: number;
  display_name?: string | null;
  seed_number?: number | null;
  notes?: string | null;
  display_order?: number;
  is_substitute?: boolean;
  schedule_notes?: string | null;
  schedule_restrictions_loaded?: boolean;
  needs_same_day_close_matches?: boolean;
}

export interface CreateTournamentGroupInput {
  tournament_id: number;
  name: string;
  group_order: number;
}

export interface CreateTournamentMatchInput {
  tournament_id: number;
  phase: MatchPhase;
  tournament_group_id?: number | null;
  team1_id?: number | null;
  team2_id?: number | null;
  court_id?: number | null;
  match_date?: string | null;
  start_time?: string | null;
  end_time?: string | null;
  match_order?: number | null;
  status?: MatchStatus;
}

export interface TournamentGroupsData {
  groups: TournamentGroup[];
  groupTeams: Array<TournamentGroupTeam & {
    team?: {
      id: number;
      display_name: string | null;
      seed_number: number | null;
      display_order: number;
      player1?: { first_name: string; last_name: string };
      player2?: { first_name: string; last_name: string };
    };
  }>;
  matches: Array<TournamentMatch & {
    team1?: {
      id: number;
      display_name: string | null;
      display_order: number;
      player1?: { first_name: string; last_name: string };
      player2?: { first_name: string; last_name: string };
      restricted_slot_ids?: number[];
    };
    team2?: {
      id: number;
      display_name: string | null;
      display_order: number;
      player1?: { first_name: string; last_name: string };
      player2?: { first_name: string; last_name: string };
      restricted_slot_ids?: number[];
    };
  }>;
  standings: TournamentGroupStanding[];
  /** Slots del torneo para mapear (match_date, start_time) → slot id en revisión de horarios */
  tournamentGroupSlots?: Array<Pick<TournamentGroupSlot, "id" | "slot_date" | "start_time" | "end_time">>;
  /** Canchas de la corrida de grupos persistidas en el torneo (revisión de horarios: slots libres por cancha). */
  groupScheduleCourtIds?: number[];
}

