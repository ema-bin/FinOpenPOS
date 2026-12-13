import { TournamentPlayoff, TournamentTeam } from "@/models/db";
import type { TournamentStatus } from "@/models/db";
import type { PlannedTournamentPreview } from "@/lib/plan-bulk-playoffs-preview";
import type { ApiResponseStandings, GroupsApiResponse, PlayoffRow, TeamDTO, TournamentDTO, AvailableSchedule, ScheduleConfig, TournamentPaymentsApiResponse, TournamentRegistrationPaymentDTO } from "@/models/dto/tournament";

export interface TournamentGroupSlotInput {
  slot_date: string;
  start_time: string;
  end_time: string;
}

export interface CreateTournamentInput {
  name: string;
  start_date?: string;
  end_date?: string;
  registration_deadline?: string;
  max_teams?: number | null;
  format?: string | null;
  description?: string | null;
  category_id?: number | null;
  is_puntuable?: boolean;
  is_grand_prix?: boolean;
  is_category_specific?: boolean;
  is_suma_13_damas?: boolean;
  has_super_tiebreak?: boolean;
  match_duration?: number;
  match_duration_quarters_onwards?: number;
  registration_fee?: number;
  group_slots?: TournamentGroupSlotInput[];
}

export interface CreateTournamentTeamInput {
  player1_id: number;
  player2_id: number;
}

export interface RegenerateScheduleInput {
  days: Array<{
    date: string;
    startTime: string;
    endTime: string;
  }>;
  matchDuration: number;
  courtIds: number[];
}

class TournamentsService {
  private baseUrl = "/api/tournaments";

  async getAll(statusFilters?: TournamentStatus[]): Promise<TournamentDTO[]> {
    const queryParams = new URLSearchParams();
    if (statusFilters && statusFilters.length > 0) {
      queryParams.set("status", statusFilters.join(","));
    }
    const queryString = queryParams.toString();
    const response = await fetch(
      queryString ? `${this.baseUrl}?${queryString}` : this.baseUrl
    );
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new Error("No tenés permiso para esto.");
      }
      throw new Error("Failed to fetch tournaments");
    }
    return response.json();
  }

  async finish(tournamentId: number): Promise<void> {
    const response = await fetch(`${this.baseUrl}/${tournamentId}/finish`, {
      method: "POST",
    });

    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new Error("No tenés permiso para esto.");
      }
      const errorData = await response.json().catch(() => ({}));
      const errorMessage = errorData.error || "Error finishing tournament";
      throw new Error(errorMessage);
    }
  }

  async cancel(id: number): Promise<void> {
    const response = await fetch(`${this.baseUrl}/${id}`, { method: "DELETE" });
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new Error("No tenés permiso para esto.");
      }
      const body = await response.json().catch(() => ({}));
      throw new Error(body.error || "No se pudo cancelar el torneo.");
    }
  }

  async getById(id: number): Promise<TournamentDTO> {
    const response = await fetch(`${this.baseUrl}/${id}`);
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new Error("No tenés permiso para esto.");
      }
      throw new Error("Failed to fetch tournament");
    }
    return response.json();
  }

  async create(input: CreateTournamentInput): Promise<TournamentDTO> {
    const response = await fetch(this.baseUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(input),
    });
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new Error("No tenés permiso para esto.");
      }
      const body = await response.json().catch(() => ({}));
      throw new Error(body.error || "Error creating tournament");
    }
    return response.json();
  }

  async uploadPromoFlyer(
    tournamentId: number,
    file: File
  ): Promise<{ url: string; promo_flyer_url: string }> {
    const formData = new FormData();
    formData.append("file", file);
    const response = await fetch(`${this.baseUrl}/${tournamentId}/promo-flyer`, {
      method: "POST",
      body: formData,
    });
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new Error("No tenés permiso para esto.");
      }
      const err = await response.json().catch(() => ({}));
      throw new Error(err.error || "Error al subir el flier");
    }
    return response.json();
  }

  async setRegistrationNotified(
    tournamentId: number,
    playerId: number,
    notified: boolean
  ): Promise<void> {
    const response = await fetch(
      `${this.baseUrl}/${tournamentId}/registration-notifications/mark`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ player_id: playerId, notified }),
      }
    );
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new Error("No tenés permiso para esto.");
      }
      const err = await response.json().catch(() => ({}));
      throw new Error(err.error || "Error al actualizar estado de notificación");
    }
  }

  async removePromoFlyer(tournamentId: number): Promise<TournamentDTO> {
    const response = await fetch(`${this.baseUrl}/${tournamentId}/promo-flyer`, {
      method: "DELETE",
    });
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new Error("No tenés permiso para esto.");
      }
      const err = await response.json().catch(() => ({}));
      throw new Error(err.error || "Error al quitar el flier");
    }
    const data = await response.json();
    return data.tournament as TournamentDTO;
  }

  async update(
    tournamentId: number,
    updates: Partial<{
      name: string;
      description: string | null;
      category_id: number | null;
      is_puntuable: boolean;
      is_grand_prix?: boolean;
      is_category_specific: boolean;
      is_suma_13_damas: boolean;
      format?: "standard" | "minitorneo" | "master" | "americano_individual" | "americano_pairs" | "americano_mixed";
      start_date: string | null;
      end_date: string | null;
      has_super_tiebreak: boolean;
      match_duration: number;
      match_duration_quarters_onwards?: number;
      registration_fee: number;
      promo_flyer_url: string | null;
    }>
  ): Promise<TournamentDTO> {
    const response = await fetch(`${this.baseUrl}/${tournamentId}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(updates),
    });
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new Error("No tenés permiso para esto.");
      }
      throw new Error("Error al actualizar el torneo");
    }
    return response.json();
  }

  async getGroups(tournamentId: number): Promise<GroupsApiResponse> {
    const response = await fetch(`${this.baseUrl}/${tournamentId}/groups`);
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new Error("No tenés permiso para esto.");
      }
      throw new Error("Failed to fetch tournament groups");
    }
    return response.json();
  }

  async getGroupsSchedulePreview(
    queryString = ""
  ): Promise<{
    tournaments: Array<{
      id: number;
      name: string;
      status: string;
      match_duration: number | null;
      groups: GroupsApiResponse["groups"];
      matches: GroupsApiResponse["matches"];
      tournamentGroupSlots: GroupsApiResponse["tournamentGroupSlots"];
      groupScheduleCourtIds: number[];
    }>;
  }> {
    const response = await fetch(
      `${this.baseUrl}/schedule-review/groups-preview${queryString}`
    );
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new Error("No tenés permiso para esto.");
      }
      throw new Error(data.error || "No se pudo cargar la vista previa de grupos");
    }
    return {
      tournaments: data.tournaments ?? [],
    };
  }

  async getGroupSlots(tournamentId: number): Promise<Array<{ id: number; slot_date: string; start_time: string; end_time: string }>> {
    const response = await fetch(`${this.baseUrl}/${tournamentId}/group-slots`);
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new Error("No tenés permiso para esto.");
      }
      throw new Error("Failed to fetch tournament group slots");
    }
    return response.json();
  }

  async createGroupSlots(
    tournamentId: number,
    groupSlots: Array<{ slot_date: string; start_time: string; end_time: string }>,
    matchDuration: number
  ): Promise<{ ok: boolean; slots: Array<{ id: number; slot_date: string; start_time: string; end_time: string }> }> {
    const response = await fetch(`${this.baseUrl}/${tournamentId}/group-slots`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ group_slots: groupSlots, match_duration: matchDuration }),
    });
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new Error("No tenés permiso para esto.");
      }
      const data = await response.json().catch(() => ({}));
      throw new Error(data.error || "Error al generar horarios");
    }
    return response.json();
  }

  async appendGroupSlots(
    tournamentId: number,
    groupSlots: Array<{ slot_date: string; start_time: string; end_time: string }>,
    matchDuration: number
  ): Promise<{
    ok: boolean;
    added: number;
    slots: Array<{ id: number; slot_date: string; start_time: string; end_time: string }>;
    restrictionsBackfill: { teamsInitialized: number; totalInserted: number };
  }> {
    const response = await fetch(`${this.baseUrl}/${tournamentId}/group-slots/append`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ group_slots: groupSlots, match_duration: matchDuration }),
    });
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new Error("No tenés permiso para esto.");
      }
      const data = await response.json().catch(() => ({}));
      throw new Error(data.error || "Error al agregar horarios");
    }
    return response.json();
  }

  async initializeTeamRestrictions(tournamentId: number, teamId: number): Promise<{ ok: boolean; inserted: number }> {
    const response = await fetch(`${this.baseUrl}/${tournamentId}/teams/${teamId}/restrictions/initialize`, {
      method: "POST",
    });
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new Error("No tenés permiso para esto.");
      }
      const data = await response.json().catch(() => ({}));
      throw new Error(data.error || "Error al inicializar disponibilidad");
    }
    return response.json();
  }

  async initializeAllTeamsRestrictions(
    tournamentId: number
  ): Promise<{ ok: boolean; teamsInitialized: number; totalInserted: number }> {
    const response = await fetch(`${this.baseUrl}/${tournamentId}/teams/initialize-restrictions`, {
      method: "POST",
    });
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new Error("No tenés permiso para esto.");
      }
      const data = await response.json().catch(() => ({}));
      throw new Error(data.error || "Error al inicializar disponibilidad");
    }
    return response.json();
  }

  async getTeams(tournamentId: number): Promise<TeamDTO[]> {
    const response = await fetch(`${this.baseUrl}/${tournamentId}/teams`);
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new Error("No tenés permiso para esto.");
      }
      throw new Error("Failed to fetch tournament teams");
    }
    return response.json();
  }

  async createTeam(tournamentId: number, input: CreateTournamentTeamInput): Promise<TournamentTeam> {
    const response = await fetch(`${this.baseUrl}/${tournamentId}/teams`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(input),
    });
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new Error("No tenés permiso para esto.");
      }
      const errorData = await response.json().catch(() => ({}));
      const errorMessage = errorData.error || "Error al crear el equipo";
      throw new Error(errorMessage);
    }
    return response.json();
  }

  async updateTeam(
    tournamentId: number,
    teamId: number,
    updates: {
      player1_id?: number;
      player2_id?: number;
      display_name?: string | null;
      seed_number?: number | null;
      notes?: string | null;
      display_order?: number;
      is_substitute?: boolean;
      schedule_notes?: string | null;
      schedule_restrictions_loaded?: boolean;
      needs_same_day_close_matches?: boolean;
    }
  ): Promise<TeamDTO> {
    const response = await fetch(`${this.baseUrl}/${tournamentId}/teams/${teamId}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(updates),
    });
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new Error("No tenés permiso para esto.");
      }
      const errorData = await response.json().catch(() => ({}));
      const errorMessage = errorData.error || "Error al actualizar el equipo";
      throw new Error(errorMessage);
    }
    return response.json();
  }

  async updateTeamOrder(
    tournamentId: number,
    teamOrders: Array<{ teamId: number; display_order: number }>
  ): Promise<TeamDTO[]> {
    const response = await fetch(`${this.baseUrl}/${tournamentId}/teams`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ team_orders: teamOrders }),
    });
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new Error("No tenés permiso para esto.");
      }
      const errorData = await response.json().catch(() => ({}));
      const errorMessage = errorData.error || "Error al actualizar el orden de los equipos";
      throw new Error(errorMessage);
    }
    return response.json();
  }

  async deleteTeam(tournamentId: number, teamId: number): Promise<void> {
    const response = await fetch(`${this.baseUrl}/${tournamentId}/teams`, {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ team_id: teamId }),
    });
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new Error("No tenés permiso para esto.");
      }
      throw new Error("Error deleting tournament team");
    }
  }

  async updateTeamRestrictions(
    tournamentId: number,
    teamId: number,
    restrictedSlotIds: number[],
    scheduleNotes?: string | null,
    needsSameDayCloseMatches?: boolean
  ): Promise<void> {
    const body: {
      restricted_slot_ids: number[];
      schedule_notes?: string | null;
      needs_same_day_close_matches?: boolean;
    } = { restricted_slot_ids: restrictedSlotIds };
    if (scheduleNotes !== undefined) {
      body.schedule_notes = scheduleNotes;
    }
    if (needsSameDayCloseMatches !== undefined) {
      body.needs_same_day_close_matches = needsSameDayCloseMatches;
    }
    const response = await fetch(`${this.baseUrl}/${tournamentId}/teams/${teamId}/restrictions`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new Error("No tenés permiso para esto.");
      }
      const errorData = await response.json().catch(() => ({}));
      const errorMessage = errorData.error || "Error al actualizar restricciones horarias";
      throw new Error(errorMessage);
    }
  }

  async getStandings(tournamentId: number): Promise<ApiResponseStandings> {
    const response = await fetch(`${this.baseUrl}/${tournamentId}/standings`);
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new Error("No tenés permiso para esto.");
      }
      throw new Error("Failed to fetch tournament standings");
    }
    return response.json();
  }

  async getPlayoffs(tournamentId: number): Promise<PlayoffRow[]> {
    const response = await fetch(`${this.baseUrl}/${tournamentId}/playoffs`);
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new Error("No tenés permiso para esto.");
      }
      throw new Error("Failed to fetch tournament playoffs");
    }
    const data = await response.json();
    // Transform repository response to PlayoffRow[] format
    // The repository returns match as optional, but PlayoffRow requires it (can be null)
    return data.map((item: any) => ({
      ...item,
      match: item.match ?? null,
    }));
  }

  async regenerateSchedule(tournamentId: number, input: RegenerateScheduleInput): Promise<void> {
    const response = await fetch(`${this.baseUrl}/${tournamentId}/regenerate-schedule`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(input),
    });
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new Error("No tenés permiso para esto.");
      }
      const errorData = await response.json().catch(() => ({}));
      const errorMessage = errorData.error || "Error al regenerar horarios";
      throw new Error(errorMessage);
    }
    return response.json();
  }

  async closeRegistration(tournamentId: number, scheduleConfig?: ScheduleConfig): Promise<void> {
    const response = await fetch(`${this.baseUrl}/${tournamentId}/close-registration`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(scheduleConfig || {}),
    });
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new Error("No tenés permiso para esto.");
      }
      const errorData = await response.json().catch(() => ({}));
      const errorMessage = errorData.error || errorData.message || "Error closing registration";
      throw new Error(errorMessage);
    }
  }

  async getRegistrationPayments(tournamentId: number): Promise<TournamentPaymentsApiResponse> {
    const response = await fetch(`${this.baseUrl}/${tournamentId}/payments`);
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new Error("No tenés permiso para esto.");
      }
      throw new Error("Failed to fetch registration payments");
    }
    return response.json();
  }

  async createRegistrationPayment(
    tournamentId: number,
    teamId: number,
    playerId: number,
    payment: {
      has_paid?: boolean;
      is_registration_free?: boolean;
      apply_registration_discount?: boolean;
      payment_method_id?: number | null;
      notes?: string | null;
    }
  ): Promise<TournamentRegistrationPaymentDTO> {
    const response = await fetch(`${this.baseUrl}/${tournamentId}/payments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tournament_team_id: teamId, player_id: playerId, ...payment }),
    });
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new Error("No tenés permiso para esto.");
      }
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || "Failed to create registration payment");
    }
    return response.json();
  }

  async updateRegistrationPayment(
    tournamentId: number,
    paymentId: number,
    updates: {
      has_paid?: boolean;
      is_registration_free?: boolean;
      apply_registration_discount?: boolean;
      payment_method_id?: number | null;
      notes?: string | null;
    }
  ): Promise<TournamentRegistrationPaymentDTO> {
    const response = await fetch(`${this.baseUrl}/${tournamentId}/payments`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ payment_id: paymentId, ...updates }),
    });
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new Error("No tenés permiso para esto.");
      }
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || "Failed to update registration payment");
    }
    return response.json();
  }

  async previewPlayoffs(
    tournamentId: number,
    config: ScheduleConfig
  ): Promise<{
    tournament: PlannedTournamentPreview;
    totalPlayoffMatches: number;
    slotsUsed: number;
  }> {
    const response = await fetch(
      `${this.baseUrl}/${tournamentId}/close-groups/preview`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(config),
      }
    );
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new Error("No tenés permiso para esto.");
      }
      throw new Error(data.error || "No se pudo planificar los playoffs");
    }
    return data;
  }

  async previewBulkPlayoffs(config: ScheduleConfig): Promise<{
    tournaments: PlannedTournamentPreview[];
    totalPlayoffMatches: number;
    slotsUsed: number;
  }> {
    const response = await fetch(`${this.baseUrl}/playoffs-ready/preview`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(config),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new Error("No tenés permiso para esto.");
      }
      throw new Error(data.error || "No se pudo planificar los playoffs");
    }
    return data;
  }

  async getPlayoffsSchedulePreview(
    queryString = ""
  ): Promise<{
    tournaments: Array<{
      id: number;
      name: string;
      status: string;
      match_duration: number | null;
      match_duration_quarters_onwards: number | null;
      rows: PlayoffRow[];
    }>;
  }> {
    const response = await fetch(
      `${this.baseUrl}/playoffs-ready/schedule-preview${queryString}`
    );
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new Error("No tenés permiso para esto.");
      }
      throw new Error(data.error || "No se pudo cargar la vista previa");
    }
    return {
      tournaments: (data.tournaments ?? []).map(
        (t: { rows?: PlayoffRow[] } & Record<string, unknown>) => ({
          ...t,
          rows: (t.rows ?? []).map((item) => ({
            ...item,
            match: (item as PlayoffRow).match ?? null,
          })),
        })
      ),
    };
  }

  async getPlayoffsReadySummary(): Promise<{
    tournamentCount: number;
    totalPlayoffMatches: number;
    maxPlayoffSlotInterval: number;
    maxPlayoffDurationMinutes: number;
    tournaments: Array<{
      id: number;
      name: string;
      playoffMatches: number;
      error?: string;
    }>;
  }> {
    const response = await fetch(`${this.baseUrl}/playoffs-ready/summary`);
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new Error("No tenés permiso para esto.");
      }
      throw new Error(data.error || "No se pudo cargar el resumen de playoffs");
    }
    return data;
  }

  async generateBulkPlayoffs(
    config: ScheduleConfig & {
      tournamentSlotPlans?: Record<
        string,
        Array<{
          date: string;
          startTime: string;
          court_id: number;
          endTime?: string;
        }>
      >;
    }
  ): Promise<{
    ok: boolean;
    tournamentsProcessed: number;
    totalPlayoffMatches: number;
    slotsUsed: number;
    results: Array<{
      tournamentId: number;
      name: string;
      ok: boolean;
      error?: string;
    }>;
  }> {
    const response = await fetch(`${this.baseUrl}/playoffs-ready/close-groups`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(config),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new Error("No tenés permiso para esto.");
      }
      throw new Error(data.error || "Error al generar playoffs en conjunto");
    }
    return data;
  }

  async markPlayoffsReady(tournamentId: number): Promise<void> {
    const response = await fetch(
      `${this.baseUrl}/${tournamentId}/mark-playoffs-ready`,
      { method: "POST" }
    );
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new Error("No tenés permiso para esto.");
      }
      throw new Error(data.error || "No se pudo marcar listo para playoffs");
    }
  }

  async reopenGroupsPhase(tournamentId: number): Promise<void> {
    const response = await fetch(
      `${this.baseUrl}/${tournamentId}/reopen-groups-phase`,
      { method: "POST" }
    );
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new Error("No tenés permiso para esto.");
      }
      throw new Error(data.error || "No se pudo reabrir la fase de grupos");
    }
  }

  async optimizeGroupAssignments(tournamentId: number): Promise<{
    swapsApplied: number;
    improved: boolean;
    message: string;
  }> {
    const response = await fetch(
      `${this.baseUrl}/${tournamentId}/optimize-group-assignments`,
      { method: "POST" }
    );
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new Error("No tenés permiso para esto.");
      }
      throw new Error(data.error || "Error al optimizar zonas");
    }
    return {
      swapsApplied: data.swapsApplied ?? 0,
      improved: Boolean(data.improved),
      message: data.message || "Optimización completada",
    };
  }
}

class TournamentMatchesService {
  private baseUrl = "/api/tournament-matches";

  async scheduleMatch(matchId: number, input: {
    date: string;
    start_time: string;
    end_time?: string;
    court_id?: number | null;
  }): Promise<void> {
    const response = await fetch(`${this.baseUrl}/${matchId}/schedule`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        match_date: input.date,
        start_time: input.start_time,
        end_time: input.end_time,
        ...(input.court_id !== undefined ? { court_id: input.court_id } : {}),
      }),
    });
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new Error("No tenés permiso para esto.");
      }
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || errorData.message || "Error scheduling match");
    }
  }

  async swapGroups(tournamentId: number, group1Id: number, group2Id: number): Promise<void> {
    const response = await fetch(`/api/tournaments/${tournamentId}/swap-groups`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        group1Id,
        group2Id,
      }),
    });
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new Error("No tenés permiso para esto.");
      }
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || errorData.message || "Error swapping groups");
    }
  }

  async swapTeams(tournamentId: number, team1Id: number, group1Id: number, team2Id: number, group2Id: number): Promise<void> {
    const response = await fetch(`/api/tournaments/${tournamentId}/swap-teams`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        team1Id,
        group1Id,
        team2Id,
        group2Id,
      }),
    });
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new Error("No tenés permiso para esto.");
      }
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || errorData.message || "Error swapping teams");
    }
  }
}

export const tournamentsService = new TournamentsService();
export const tournamentMatchesService = new TournamentMatchesService();

