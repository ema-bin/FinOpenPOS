// DTOs (Data Transfer Objects) for tournaments
// These types include relations and computed fields for API responses and UI

import type { TournamentStatus, MatchPhase, MatchStatus } from "../db/tournament";
import type { Player } from "../db/player";

// Tournament DTOs
export interface TournamentDTO {
  id: number;
  name: string;
  description: string | null;
  category_id: number | null;
  category: string | null; // nombre desde join, para mostrar
  is_puntuable: boolean;
  is_grand_prix: boolean;
  is_category_specific: boolean;
  is_suma_13_damas: boolean;
  format?: "standard" | "minitorneo" | "master" | "americano_individual" | "americano_pairs" | "americano_mixed";
  points_target?: number | null;
  americano_rounds?: number | null;
  transition_minutes?: number;
  start_time?: string | null;
  max_entries?: number | null;
  americano_fixture_stale?: boolean;
  americano_duration_custom?: boolean;
  group_schedule_court_ids?: number[] | null;
  status: TournamentStatus;
  has_super_tiebreak: boolean;
  match_duration: number;
  /** Playoffs (todas las rondas); si falta (API vieja), usar match_duration */
  match_duration_quarters_onwards?: number;
  registration_fee: number;
  promo_flyer_url?: string | null;
  start_date?: string | null;
  end_date?: string | null;
}

// Tournament with minimal fields for lists
export interface TournamentListItem {
  id: number;
  name: string;
  description: string | null;
  category_id: number | null;
  category: string | null;
  is_puntuable: boolean;
  is_grand_prix: boolean;
  is_category_specific: boolean;
  is_suma_13_damas: boolean;
  format?: "standard" | "minitorneo" | "master" | "americano_individual" | "americano_pairs" | "americano_mixed";
  points_target?: number | null;
  americano_rounds?: number | null;
  transition_minutes?: number;
  start_time?: string | null;
  max_entries?: number | null;
  americano_fixture_stale?: boolean;
  americano_duration_custom?: boolean;
  group_schedule_court_ids?: number[] | null;
  status: TournamentStatus;
}

// Reusable Player nested DTO (shared type)
export type PlayerNestedDTO = {
  id: number;
  first_name: string;
  last_name: string;
};

// Team DTOs
export interface TeamPlayer extends PlayerNestedDTO {}

export interface AvailableSchedule {
  id: number;
  tournament_id: number;
  date: string; // YYYY-MM-DD - Fecha específica
  start_time: string; // HH:MM
  end_time: string; // HH:MM
}

export interface TeamDTO {
  id: number;
  display_name: string | null;
  seed_number: number | null;
  player1: TeamPlayer;
  player2: TeamPlayer;
  display_order: number;
  is_substitute: boolean;
  schedule_notes: string | null;
  schedule_restrictions_loaded?: boolean;
  needs_same_day_close_matches?: boolean;
  restricted_slot_ids?: number[]; // IDs de tournament_group_slots en los que el equipo NO puede jugar
  standings?: Array<{
    position: number;
    group?: {
      name: string;
    };
  }>; // Posición y zona del equipo en la fase de grupos
}

// Group DTOs
export interface GroupDTO {
  id: number;
  name: string;
  group_order?: number;
}

export interface GroupTeamDTO {
  id: number;
  tournament_group_id: number;
  team: TeamDTO | null;
}

// Match DTOs
export interface MatchDTO {
  id: number;
  tournament_group_id: number | null;
  phase: MatchPhase;
  status: MatchStatus;
  match_date: string | null;
  start_time: string | null;
  end_time: string | null;
  match_order?: number | null;
  court_id: number | null;
  set1_team1_games: number | null;
  set1_team2_games: number | null;
  set2_team1_games: number | null;
  set2_team2_games: number | null;
  set3_team1_games: number | null;
  set3_team2_games: number | null;
  super_tiebreak_team1_points: number | null;
  super_tiebreak_team2_points: number | null;
  team1: TeamDTO | null;
  team2: TeamDTO | null;
  photo_url?: string | null;
}

// Standing DTOs
export interface StandingDTO {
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
  team?: TeamDTO; // Optional team relation
}

// Playoff DTOs
export interface PlayoffRow {
  id: number;
  tournament_id: number;
  round: string;
  bracket_pos: number;
  source_team1: string | null;
  source_team2: string | null;
  match: {
    id: number;
    team1_id: number | null;
    team2_id: number | null;
    status: MatchStatus;
    match_date: string | null;
    start_time: string | null;
    end_time: string | null;
    court_id: number | null;
    photo_url?: string | null;
    set1_team1_games: number | null;
    set1_team2_games: number | null;
    set2_team1_games: number | null;
    set2_team2_games: number | null;
    set3_team1_games: number | null;
    set3_team2_games: number | null;
    super_tiebreak_team1_points: number | null;
    super_tiebreak_team2_points: number | null;
    team1: (TeamDTO & {
      standings?: Array<{
        position: number;
        group?: { name: string };
      }>;
    }) | null;
    team2: (TeamDTO & {
      standings?: Array<{
        position: number;
        group?: { name: string };
      }>;
    }) | null;
  } | null;
}

// API Response DTOs
export interface TournamentGroupSlotSummary {
  id: number;
  slot_date: string;
  start_time: string;
  end_time: string;
}

export interface GroupsApiResponse {
  groups: GroupDTO[];
  groupTeams: GroupTeamDTO[];
  matches: MatchDTO[];
  standings?: StandingDTO[];
  /** Slots del torneo para revisión de horarios (detectar violación de restricciones) */
  tournamentGroupSlots?: TournamentGroupSlotSummary[];
  /** Canchas usadas al generar horarios de zona (slots × canchas), persistidas en el torneo */
  groupScheduleCourtIds?: number[];
}

export interface TeamsApiResponse {
  teams: TeamDTO[];
}

export interface PlayoffsApiResponse {
  rows: PlayoffRow[];
}

export interface ApiResponseStandings {
  groups: GroupDTO[];
  standings: StandingDTO[];
  matches: MatchDTO[];
  groupTeams?: GroupTeamDTO[];
}

// Schedule DTOs
export interface ScheduleDay {
  date: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  endTime: string; // HH:MM
}

export interface SchedulePhysicalSlotCourtSelection {
  /**
   * tournament_group_slots.id si el hueco viene del torneo.
   * Opcional cuando el día fue agregado a mano (se reusa un id modelo de la misma ventana horaria).
   */
  tournamentGroupSlotId?: number;
  courtId: number;
  slotDate: string;
  startTime: string;
  endTime: string;
}

export interface ScheduleConfig {
  days: ScheduleDay[];
  matchDuration: number; // minutes
  courtIds: number[];
  /**
   * Si está presente con al menos una fila: programar usando solo estas combinaciones (ventana × cancha),
   * igual que Equipos → generar horarios. Las ventanas se descomponen en turnos playoff.
   */
  selectedPhysicalSlots?: SchedulePhysicalSlotCourtSelection[];
}

// Tournament Registration Payment DTOs
export interface TournamentRegistrationPaymentDTO {
  id: number | null;
  tournament_id: number;
  tournament_team_id: number;
  player_id: number;
  has_paid: boolean;
  payment_method_id: number | null;
  payment_method?: {
    id: number;
    name: string;
  } | null;
  notes: string | null;
  created_at: string | null;
  updated_at: string | null;
  /** Monto a cobrar según reglas (descuentos / gratis manual). */
  amount_due?: number;
  pricing_reason?: string | null;
  /** Monto de la regla automática, sin gratis ni descuento manual. */
  rules_amount_due?: number;
  rules_pricing_reason?: string | null;
  /** Marcado manual: inscripción sin costo */
  is_registration_free?: boolean;
  /** Marcado manual: aplica el porcentaje de categoría inferior. */
  apply_registration_discount?: boolean;
  player?: {
    id: number;
    first_name: string;
    last_name: string;
  };
  team?: {
    id: number;
    display_name: string | null;
    display_order: number;
  };
}

export interface RegistrationPricingSettingsDTO {
  puntuable_lower_category_discount_percent: number;
}

export interface TournamentPaymentsApiResponse {
  payments: TournamentRegistrationPaymentDTO[];
  registration_fee: number;
  /** Presente cuando el servidor tiene la tabla de configuración de cuotas. */
  pricing_settings?: RegistrationPricingSettingsDTO;
}
