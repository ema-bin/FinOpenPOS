"use client";

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { MatchResultForm } from "@/components/match-result-form";
import { setsToWinMatch } from "@/lib/tournament-format";
import { Loader2Icon, PencilIcon, CheckIcon, XIcon, ArrowLeftIcon, FlagIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatDate, formatTimeRange, resolveMatchEndTime } from "@/lib/date-utils";
import { parseLocalDate } from "@/lib/court-slots-utils";
import { TournamentScheduleDialog, ScheduleConfig } from "@/components/tournament-schedule-dialog";
import { PlayoffSchedulePreview } from "@/components/playoff-schedule-preview";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type {
  TournamentDTO,
  GroupDTO,
  GroupTeamDTO,
  MatchDTO,
  StandingDTO,
  GroupsApiResponse,
  TeamDTO,
  AvailableSchedule,
} from "@/models/dto/tournament";
import { MASTERS_PLAYOFF_MATCH_COUNT } from "@/lib/masters-tournament";
import { isMastersFormat } from "@/lib/tournament-format";
import type { PlannedTournamentPreview } from "@/lib/plan-bulk-playoffs-preview";
import {
  buildExplicitSlotsFromPlannedTournament,
  validatePlannedTournamentSchedule,
} from "@/lib/assign-playoff-schedule-to-matches";
import type { CourtDTO } from "@/models/dto/court";
import { tournamentsService, tournamentMatchesService } from "@/services";
import { allGroupMatchesHaveResults } from "@/lib/group-match-results";
import { isGroupTestToolsEnabledClient } from "@/lib/group-test-tools";

// Using TournamentDetailDTO from models

function teamLabel(team: TeamDTO | null, matchOrder?: number | null, isTeam1?: boolean) {
  if (!team) {
    // Para grupos de 4, mostrar labels descriptivos según el match_order
    // Verificar que matchOrder sea exactamente 3 o 4 (no undefined ni null)
    if (matchOrder === 3) {
      // Partido 3: GANADOR partido 1 vs GANADOR partido 2
      return isTeam1 ? "GANADOR 1" : "GANADOR 2";
    } else if (matchOrder === 4) {
      // Partido 4: PERDEDOR partido 1 vs PERDEDOR partido 2
      return isTeam1 ? "PERDEDOR 1" : "PERDEDOR 2";
    }
    return "Equipo";
  }
  if (team.display_name) return team.display_name;
  return `${team.player1?.first_name ?? ""} ${team.player1?.last_name ?? ""} / ${
    team.player2?.first_name ?? ""
  } ${team.player2?.last_name ?? ""}`;
}

// Función para obtener el color del grupo basado en su índice
function getGroupColor(groupIndex: number): { bg: string; text: string; border: string; badgeBg: string; badgeText: string } {
  const colorSchemes = [
    // Azules
    { bg: "bg-blue-50", text: "text-blue-700", border: "border-blue-200", badgeBg: "bg-blue-100", badgeText: "text-blue-800" },
    // Verdes
    { bg: "bg-green-50", text: "text-green-700", border: "border-green-200", badgeBg: "bg-green-100", badgeText: "text-green-800" },
    // Amarillos
    { bg: "bg-amber-50", text: "text-amber-700", border: "border-amber-200", badgeBg: "bg-amber-100", badgeText: "text-amber-800" },
    // Naranjas
    { bg: "bg-orange-50", text: "text-orange-700", border: "border-orange-200", badgeBg: "bg-orange-100", badgeText: "text-orange-800" },
    // Púrpuras
    { bg: "bg-purple-50", text: "text-purple-700", border: "border-purple-200", badgeBg: "bg-purple-100", badgeText: "text-purple-800" },
    // Rosas
    { bg: "bg-pink-50", text: "text-pink-700", border: "border-pink-200", badgeBg: "bg-pink-100", badgeText: "text-pink-800" },
    // Cyan
    { bg: "bg-cyan-50", text: "text-cyan-700", border: "border-cyan-200", badgeBg: "bg-cyan-100", badgeText: "text-cyan-800" },
    // Indigo
    { bg: "bg-indigo-50", text: "text-indigo-700", border: "border-indigo-200", badgeBg: "bg-indigo-100", badgeText: "text-indigo-800" },
  ];
  
  return colorSchemes[groupIndex % colorSchemes.length] || colorSchemes[0];
}

function getMatchTimestamp(match: MatchDTO): number | null {
  if (!match.match_date) return null;
  const baseDate = parseLocalDate(match.match_date);
  if (!match.start_time) {
    baseDate.setHours(0, 0, 0, 0);
    return baseDate.getTime();
  }

  const [hoursStr, minutesStr] = match.start_time.split(":");
  const hours = Number(hoursStr);
  const minutes = Number(minutesStr);
  if (Number.isNaN(hours) || Number.isNaN(minutes)) {
    baseDate.setHours(0, 0, 0, 0);
    return baseDate.getTime();
  }

  baseDate.setHours(hours, minutes, 0, 0);
  return baseDate.getTime();
}

function compareMatchDateTime(a: MatchDTO, b: MatchDTO): number {
  const aTimestamp = getMatchTimestamp(a);
  const bTimestamp = getMatchTimestamp(b);

  if (aTimestamp !== null && bTimestamp !== null) {
    return aTimestamp - bTimestamp;
  }
  if (aTimestamp !== null) {
    return -1;
  }
  if (bTimestamp !== null) {
    return 1;
  }

  if (a.start_time && b.start_time) {
    const timeCompare = a.start_time.localeCompare(b.start_time);
    if (timeCompare !== 0) return timeCompare;
  } else if (a.start_time) {
    return -1;
  } else if (b.start_time) {
    return 1;
  }

  const orderA = a.match_order ?? Number.MAX_SAFE_INTEGER;
  const orderB = b.match_order ?? Number.MAX_SAFE_INTEGER;
  if (orderA !== orderB) {
    return orderA - orderB;
  }

  return a.id - b.id;
}

// Fetch functions para React Query
async function fetchTournamentGroups(tournamentId: number): Promise<GroupsApiResponse> {
  return tournamentsService.getGroups(tournamentId);
}

async function fetchTournamentPlayoffs(tournamentId: number): Promise<any[]> {
  return tournamentsService.getPlayoffs(tournamentId);
}

export default function GroupsTab({
  tournament,
}: {
  tournament: Pick<
    TournamentDTO,
    | "id"
    | "name"
    | "has_super_tiebreak"
    | "match_duration"
    | "match_duration_quarters_onwards"
    | "status"
    | "format"
  >;
}) {
  const queryClient = useQueryClient();
  const [planningPlayoffs, setPlanningPlayoffs] = useState(false);
  const [confirmingPlayoffs, setConfirmingPlayoffs] = useState(false);
  const groupDurationMinutes = Math.max(15, tournament.match_duration ?? 60);
  const [editingMatchId, setEditingMatchId] = useState<number | null>(null);
  const [editDate, setEditDate] = useState<string>("");
  const [editTime, setEditTime] = useState<string>("");
  const [editEndTime, setEditEndTime] = useState<string>("");
  const [editCourtId, setEditCourtId] = useState<string>("none");
  const [scheduleDialogOpen, setScheduleDialogOpen] = useState(false);
  const [confirmPreviewOpen, setConfirmPreviewOpen] = useState(false);
  const [schedulePreviewOpen, setSchedulePreviewOpen] = useState(false);
  const [pendingScheduleConfig, setPendingScheduleConfig] =
    useState<ScheduleConfig | null>(null);
  const [plannedPreview, setPlannedPreview] =
    useState<PlannedTournamentPreview | null>(null);
  const [deletingGroups, setDeletingGroups] = useState(false);
  const [playoffsError, setPlayoffsError] = useState<string | null>(null);
  const [reopeningReview, setReopeningReview] = useState(false);
  const [showDeleteGroupsDialog, setShowDeleteGroupsDialog] = useState(false);
  const [simulatingResults, setSimulatingResults] = useState(false);
  const [clearingResults, setClearingResults] = useState(false);
  const groupTestToolsEnabled = isGroupTestToolsEnabledClient();
  const [markingPlayoffsReady, setMarkingPlayoffsReady] = useState(false);
  const [reopeningGroupsPhase, setReopeningGroupsPhase] = useState(false);

  // React Query para compartir cache con TeamsTab
  const {
    data,
    isLoading: loading,
    refetch: refetchGroups,
  } = useQuery({
    queryKey: ["tournament-groups", tournament.id], // Mismo key que TeamsTab
    queryFn: () => fetchTournamentGroups(tournament.id),
    staleTime: 1000 * 30, // 30 segundos
  });

  const {
    data: playoffsData = [],
  } = useQuery({
    queryKey: ["tournament-playoffs", tournament.id],
    queryFn: () => fetchTournamentPlayoffs(tournament.id),
    staleTime: 1000 * 30,
  });


  // Obtener canchas para mostrar nombres
  const { data: courts = [] } = useQuery<CourtDTO[]>({
    queryKey: ["courts"],
    queryFn: async () => {
      const response = await fetch("/api/courts?onlyActive=true");
      if (!response.ok) return [];
      return response.json();
    },
    staleTime: 1000 * 60 * 5, // 5 minutos
  });

  // Crear mapa de ID a nombre de cancha
  const courtMap = new Map<number, string>();
  courts.forEach((court) => {
    courtMap.set(court.id, court.name);
  });

  const hasPlayoffs = playoffsData && playoffsData.length > 0;

  // Función load ahora solo invalida cache
  const load = () => {
    queryClient.invalidateQueries({ queryKey: ["tournament-groups", tournament.id] });
  };

  // Calcular estimado de matches de playoffs
  const calculatePlayoffMatchCount = (): number => {
    if (isMastersFormat(tournament.format)) return MASTERS_PLAYOFF_MATCH_COUNT;
    if (!data) return 0;
    
    // Calcular cuántos equipos clasifican
    let totalQualified = 0;
    data.groups.forEach((group) => {
      const groupTeams = data.groupTeams.filter(gt => gt.tournament_group_id === group.id);
      const size = groupTeams.length;
      // Zonas de 3: pasan 2, zonas de 4: pasan 3
      if (size === 4) {
        totalQualified += 3;
      } else {
        totalQualified += 2;
      }
    });

    if (totalQualified < 2) return 0;

    // Calcular matches totales (suma de todas las rondas)
    // Estimación: si hay N equipos, habrá aproximadamente N-1 matches en total
    // Pero esto es una estimación conservadora
    return Math.max(totalQualified - 1, 1);
  };

  const handleCloseGroups = () => {
    setScheduleDialogOpen(true);
  };

  const handleConfirmSchedule = async (config: ScheduleConfig) => {
    try {
      setPlanningPlayoffs(true);
      setPlayoffsError(null);
      const preview = await tournamentsService.previewPlayoffs(
        tournament.id,
        config
      );
      setPendingScheduleConfig(config);
      setPlannedPreview(preview.tournament);
      setScheduleDialogOpen(false);
      setConfirmPreviewOpen(true);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Error al planificar playoffs. Por favor, intentá nuevamente.";
      setPlayoffsError(message);
    } finally {
      setPlanningPlayoffs(false);
    }
  };

  const handleConfirmAndGeneratePlayoffs = async () => {
    if (!pendingScheduleConfig || !plannedPreview) return;

    const validationError = validatePlannedTournamentSchedule(plannedPreview);
    if (validationError) {
      toast.error(validationError);
      return;
    }

    try {
      setConfirmingPlayoffs(true);
      const explicitPlayoffSlots =
        buildExplicitSlotsFromPlannedTournament(plannedPreview);
      const res = await fetch(
        `/api/tournaments/${tournament.id}/close-groups`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...pendingScheduleConfig,
            explicitPlayoffSlots,
          }),
        }
      );
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || "Error al generar playoffs");
      }
      setConfirmPreviewOpen(false);
      setPendingScheduleConfig(null);
      setPlannedPreview(null);
      setSchedulePreviewOpen(true);
      toast.success("Playoffs generados correctamente");
      void queryClient.invalidateQueries({
        queryKey: ["tournament-playoffs", tournament.id],
      });
      void queryClient.invalidateQueries({
        queryKey: ["playoffs-schedule-preview"],
      });
      void queryClient.invalidateQueries({ queryKey: ["tournament", tournament.id] });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Error al generar playoffs. Por favor, intentá nuevamente.";
      toast.error(message);
    } finally {
      setConfirmingPlayoffs(false);
    }
  };

  const handleConfirmPreviewOpenChange = (open: boolean) => {
    if (!open && confirmPreviewOpen) {
      const confirmed = window.confirm(
        "¿Cancelar? Los playoffs todavía no se generaron. Podés volver a configurar los horarios."
      );
      if (!confirmed) return;
      setPendingScheduleConfig(null);
      setPlannedPreview(null);
    }
    setConfirmPreviewOpen(open);
  };

  const handleStartEdit = (match: MatchDTO) => {
    setEditingMatchId(match.id);
    // Convertir fecha a formato YYYY-MM-DD para el input
    setEditDate(match.match_date ? match.match_date.split("T")[0] : "");
    const start = match.start_time || "";
    setEditTime(start);
    setEditEndTime(
      resolveMatchEndTime(start, match.end_time, groupDurationMinutes) || ""
    );
    setEditCourtId(match.court_id ? String(match.court_id) : "none");
  };

  const handleCancelEdit = () => {
    setEditingMatchId(null);
    setEditDate("");
    setEditTime("");
    setEditEndTime("");
    setEditCourtId("none");
  };

  const handleSaveSchedule = async (matchId: number) => {
    try {
      if (!editDate || !editTime) {
        alert("Fecha y hora de inicio son requeridos");
        return;
      }

      const endTime =
        editEndTime.trim() ||
        resolveMatchEndTime(editTime, null, groupDurationMinutes) ||
        editTime;

      await tournamentMatchesService.scheduleMatch(matchId, {
        date: editDate,
        start_time: editTime,
        end_time: endTime,
        court_id: editCourtId === "none" ? undefined : Number(editCourtId),
      });
      setEditingMatchId(null);
      setEditDate("");
      setEditTime("");
      setEditEndTime("");
      setEditCourtId("none");
      load();
    } catch (err: any) {
      console.error(err);
      alert(err.message || "Error al actualizar horario");
    }
  };

  const handleReopenScheduleReview = async () => {
    if (!confirm("¿Estás seguro de volver a revisión de horarios? Solo podrás hacerlo si no hay resultados cargados.")) {
      return;
    }

    try {
      setReopeningReview(true);
      const response = await fetch(`/api/tournaments/${tournament.id}/reopen-schedule-review`, {
        method: "POST",
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        alert(errorData.error || "Error al volver a revisión de horarios");
        return;
      }

      // Invalidar cache y recargar
      load();
      queryClient.invalidateQueries({ queryKey: ["tournament", tournament.id] });
      // Recargar la página para actualizar el estado y habilitar los tabs
      window.location.reload();
    } catch (err: any) {
      console.error(err);
      alert(err.message || "Error al volver a revisión de horarios");
    } finally {
      setReopeningReview(false);
    }
  };

  const handleSimulateResults = async () => {
    if (!confirm("¿Estás seguro de simular resultados para todos los partidos de grupo? Esto sobrescribirá cualquier resultado existente.")) {
      return;
    }

    try {
      setSimulatingResults(true);
      const response = await fetch(`/api/tournaments/${tournament.id}/simulate-group-results`, {
        method: "POST",
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        alert(errorData.error || "Error al simular resultados");
        return;
      }

      const data = await response.json();
      alert(data.message || `Se simularon ${data.results?.length || 0} partidos`);

      // Recargar los datos
      load();
    } catch (err: any) {
      console.error(err);
      alert(err.message || "Error al simular resultados");
    } finally {
      setSimulatingResults(false);
    }
  };

  const handleClearAllResults = async () => {
    if (
      !confirm(
        "¿Limpiar todos los resultados de zona? Los partidos volverán a estado programado y se resetearán las tablas de posiciones."
      )
    ) {
      return;
    }

    try {
      setClearingResults(true);
      const response = await fetch(`/api/tournaments/${tournament.id}/clear-group-results`, {
        method: "POST",
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        alert(errorData.error || "Error al limpiar resultados");
        return;
      }

      const result = await response.json();
      alert(result.message || "Resultados limpiados");
      load();
      queryClient.invalidateQueries({ queryKey: ["tournament", tournament.id] });
      queryClient.invalidateQueries({ queryKey: ["tournaments"] });
      if (tournament.status === "playoffs_ready") {
        window.location.reload();
      }
    } catch (err: unknown) {
      console.error(err);
      alert(err instanceof Error ? err.message : "Error al limpiar resultados");
    } finally {
      setClearingResults(false);
    }
  };

  const handleDeleteGroupsPhase = async () => {
    try {
      setDeletingGroups(true);
      const response = await fetch(`/api/tournaments/${tournament.id}/groups`, {
        method: "DELETE",
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        alert(errorData.error || "Error al eliminar la fase de grupos");
        return;
      }

      // Cerrar el diálogo
      setShowDeleteGroupsDialog(false);

      // Invalidar cache y recargar
      load();
      queryClient.invalidateQueries({ queryKey: ["tournament", tournament.id] });
      queryClient.invalidateQueries({ queryKey: ["tournament-playoffs", tournament.id] });
      // Recargar la página para actualizar el estado y habilitar los tabs
      window.location.reload();
    } catch (err: any) {
      console.error(err);
      alert(err.message || "Error al eliminar la fase de grupos");
    } finally {
      setDeletingGroups(false);
    }
  };

  // Verificar si hay resultados cargados
  const hasResults = data?.matches.some(m => 
    m.set1_team1_games !== null || 
    m.set1_team2_games !== null ||
    m.status === "finished" ||
    m.status === "in_progress"
  ) || false;

  const allGroupMatchesHaveResultsLoaded = allGroupMatchesHaveResults(
    data?.matches ?? []
  );

  const handleMarkPlayoffsReady = async () => {
    if (
      !confirm(
        "¿Marcar este torneo como listo para playoffs? Podrás generar la llave desde la vista global o desde acá cuando corresponda."
      )
    ) {
      return;
    }
    try {
      setMarkingPlayoffsReady(true);
      await tournamentsService.markPlayoffsReady(tournament.id);
      toast.success("Torneo marcado como listo para playoffs");
      queryClient.invalidateQueries({ queryKey: ["tournament", tournament.id] });
      queryClient.invalidateQueries({ queryKey: ["tournaments"] });
      window.location.reload();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Error al marcar estado");
    } finally {
      setMarkingPlayoffsReady(false);
    }
  };

  const handleReopenGroupsPhase = async () => {
    if (!confirm("¿Volver a fase de grupos en progreso? (solo si aún no generaste playoffs)")) {
      return;
    }
    try {
      setReopeningGroupsPhase(true);
      await tournamentsService.reopenGroupsPhase(tournament.id);
      toast.success("Torneo vuelto a fase de grupos");
      queryClient.invalidateQueries({ queryKey: ["tournament", tournament.id] });
      queryClient.invalidateQueries({ queryKey: ["tournaments"] });
      window.location.reload();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Error al reabrir fase de grupos");
    } finally {
      setReopeningGroupsPhase(false);
    }
  };





  if (loading) {
    return (
      <div className="h-[200px] flex items-center justify-center">
        <Loader2Icon className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  if (!data || data.groups.length === 0) {
    return (
      <Card className="border-none shadow-none p-0">
        <CardHeader className="px-0 pt-0">
          <CardTitle>Fase de grupos</CardTitle>
          <CardDescription>
            No hay zonas generadas todavía. Cerrá la inscripción en la pestaña
            Equipos para que se creen automáticamente.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <Card className="border-none shadow-none p-0 space-y-4">
      <CardHeader className="px-0 pt-0 flex items-center justify-between">
        <div>
          <CardTitle>Fase de grupos</CardTitle>
          <CardDescription>
            {tournament.status === "playoffs_ready"
              ? "Grupos finalizados. Este torneo está listo para generar playoffs (global o individual)."
              : "Cargá resultados set por set. Cuando todos los partidos de zona tengan resultado, marcá el torneo como listo para playoffs."}
          </CardDescription>
        </div>
        <div className="flex flex-wrap gap-2">
          {tournament.status === "in_progress" && !hasResults && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleReopenScheduleReview}
              disabled={reopeningReview}
            >
              {reopeningReview ? (
                <>
                  <Loader2Icon className="h-3 w-3 animate-spin mr-1" />
                  Volviendo...
                </>
              ) : (
                <>
                  <ArrowLeftIcon className="h-3 w-3 mr-1" />
                  Volver a revisión de horarios
                </>
              )}
            </Button>
          )}
          {groupTestToolsEnabled && !hasPlayoffs && (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={handleSimulateResults}
                disabled={simulatingResults || clearingResults}
              >
                {simulatingResults ? (
                  <>
                    <Loader2Icon className="h-3 w-3 animate-spin mr-1" />
                    Simulando...
                  </>
                ) : (
                  <>🎲 Simular resultados</>
                )}
              </Button>
              {hasResults && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleClearAllResults}
                  disabled={simulatingResults || clearingResults}
                >
                  {clearingResults ? (
                    <>
                      <Loader2Icon className="h-3 w-3 animate-spin mr-1" />
                      Limpiando...
                    </>
                  ) : (
                    <>
                      <XIcon className="h-3 w-3 mr-1" />
                      Limpiar resultados
                    </>
                  )}
                </Button>
              )}
            </>
          )}
          <Button
            variant="destructive"
            size="sm"
            onClick={() => setShowDeleteGroupsDialog(true)}
            disabled={true}
            hidden={true}
          >
            <XIcon className="h-3 w-3 mr-1" />
            Eliminar fase de grupos
          </Button>
          {tournament.status === "in_progress" && !hasPlayoffs && (
            <Button
              variant="default"
              size="sm"
              onClick={handleMarkPlayoffsReady}
              disabled={markingPlayoffsReady || !allGroupMatchesHaveResultsLoaded}
              title={
                allGroupMatchesHaveResultsLoaded
                  ? undefined
                  : "Todos los partidos de zona deben tener resultado cargado"
              }
            >
              {markingPlayoffsReady ? (
                <Loader2Icon className="h-3 w-3 animate-spin mr-1" />
              ) : (
                <FlagIcon className="h-3 w-3 mr-1" />
              )}
              Listo para playoffs
            </Button>
          )}
          {tournament.status === "playoffs_ready" && !hasPlayoffs && (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={handleReopenGroupsPhase}
                disabled={reopeningGroupsPhase}
              >
                {reopeningGroupsPhase ? (
                  <Loader2Icon className="h-3 w-3 animate-spin mr-1" />
                ) : (
                  <ArrowLeftIcon className="h-3 w-3 mr-1" />
                )}
                Volver a grupos
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={handleCloseGroups}
                disabled={planningPlayoffs || confirmingPlayoffs}
              >
                {(planningPlayoffs || confirmingPlayoffs) && (
                  <Loader2Icon className="h-3 w-3 animate-spin mr-1" />
                )}
                Generar playoffs
              </Button>
            </>
          )}
        </div>
      </CardHeader>

      <TournamentScheduleDialog
        open={scheduleDialogOpen}
        onOpenChange={(open) => {
          setScheduleDialogOpen(open);
          if (!open) {
            setPlayoffsError(null);
          }
        }}
        onConfirm={handleConfirmSchedule}
        matchCount={calculatePlayoffMatchCount()}
        tournamentId={tournament.id}
        preferTournamentSlotGrid
        tournamentMatchDuration={tournament.match_duration}
        tournamentMatchDurationQuartersOnwards={
          tournament.match_duration_quarters_onwards ?? tournament.match_duration
        }
        error={playoffsError}
        isLoading={planningPlayoffs}
      />

      <Dialog
        open={confirmPreviewOpen && Boolean(plannedPreview)}
        onOpenChange={handleConfirmPreviewOpenChange}
      >
        <DialogContent
          className="max-w-5xl max-h-[90vh] overflow-y-auto"
          onPointerDownOutside={(e) => e.preventDefault()}
          onEscapeKeyDown={(e) => e.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle>Confirmar plan de playoffs</DialogTitle>
            <DialogDescription>
              {plannedPreview
                ? `Vista previa de ${plannedPreview.matches.length} partido(s). Podés editar fecha, hora y cancha antes de confirmar.`
                : "Revisá el plan antes de generar los playoffs."}
            </DialogDescription>
          </DialogHeader>

          {plannedPreview && (
            <PlayoffSchedulePreview
              plannedTournaments={[plannedPreview]}
              onPlannedTournamentsChange={(updated) => {
                setPlannedPreview(updated[0] ?? null);
              }}
              title="Horarios planificados"
              description="Usá el lápiz para editar o Intercambiar para permutar horarios entre dos partidos."
              compact
            />
          )}

          <DialogFooter className="gap-2 sm:gap-0 pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={confirmingPlayoffs}
              onClick={() => handleConfirmPreviewOpenChange(false)}
            >
              Volver
            </Button>
            <Button
              type="button"
              disabled={confirmingPlayoffs || !pendingScheduleConfig}
              onClick={handleConfirmAndGeneratePlayoffs}
            >
              {confirmingPlayoffs ? (
                <Loader2Icon className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <CheckIcon className="h-4 w-4 mr-2" />
              )}
              Confirmar y generar playoffs
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={schedulePreviewOpen} onOpenChange={setSchedulePreviewOpen}>
        <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Horarios de playoffs generados</DialogTitle>
            <DialogDescription>
              Revisá los partidos y ajustá manualmente fecha, hora o cancha si hace falta.
            </DialogDescription>
          </DialogHeader>
          <PlayoffSchedulePreview
            tournamentIds={[tournament.id]}
            title="Vista previa"
            compact
          />
        </DialogContent>
      </Dialog>

      {/* Diálogo de confirmación para eliminar fase de grupos */}
      <Dialog open={showDeleteGroupsDialog} onOpenChange={setShowDeleteGroupsDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirmar eliminación de fase de grupos</DialogTitle>
            <DialogDescription>
              ¿Estás seguro de que deseas eliminar toda la fase de grupos? Esta acción eliminará:
              <ul className="list-disc list-inside mt-2 space-y-1">
                <li>Todos los grupos y zonas</li>
                <li>Todos los partidos y resultados</li>
                <li>Todas las posiciones y estadísticas</li>
                <li>Los playoffs si existen</li>
              </ul>
              <p className="mt-2 font-semibold text-amber-600">
                El torneo volverá al estado de inscripción. Esta acción no se puede deshacer.
              </p>
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowDeleteGroupsDialog(false)}
              disabled={deletingGroups}
            >
              Cancelar
            </Button>
            <Button variant="destructive" onClick={handleDeleteGroupsPhase} disabled={deletingGroups}>
              {deletingGroups ? (
                <>
                  <Loader2Icon className="h-4 w-4 animate-spin mr-2" />
                  Eliminando...
                </>
              ) : (
                "Confirmar y eliminar"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <CardContent className="px-0 space-y-3">
        {(() => {
          // Ordenar grupos por group_order o por nombre para consistencia
          const sortedGroups = [...data.groups].sort((a, b) => {
            // Si tienen group_order, usar eso
            if (a.group_order !== undefined && b.group_order !== undefined) {
              return a.group_order - b.group_order;
            }
            // Si no, ordenar por nombre
            return a.name.localeCompare(b.name);
          });

          // Crear mapa de grupo id -> nombre de grupo y su índice (basado en orden)
          const groupMap = new Map<number, { name: string; index: number }>();
          sortedGroups.forEach((g, index) => {
            groupMap.set(g.id, { name: g.name, index });
          });

          const matchesForEditing = [...data.matches].sort(compareMatchDateTime);

          if (matchesForEditing.length === 0) {
            return (
              <div className="text-center py-8 text-muted-foreground">
                No hay partidos generados todavía.
              </div>
            );
          }

          return (
            <div className="space-y-3">
              {matchesForEditing.map((match) => {
                const team1Name = teamLabel(match.team1, match.match_order, true);
                const team2Name = teamLabel(match.team2, match.match_order, false);
                const groupInfo = match.tournament_group_id
                  ? groupMap.get(match.tournament_group_id)
                  : null;
                const groupName = groupInfo?.name || "Sin grupo";
                const groupColor = groupInfo
                  ? getGroupColor(groupInfo.index)
                  : {
                      bg: "bg-gray-100",
                      text: "text-gray-700",
                      border: "border-gray-200",
                      badgeBg: "bg-gray-200",
                      badgeText: "text-gray-800",
                    };

                return (
                  <div
                    key={match.id}
                    className={`border rounded-lg shadow-sm overflow-hidden ${groupColor.border}`}
                  >
                    <div className={`${groupColor.bg} border-b px-4 py-2`}>
                      {editingMatchId === match.id ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <Input
                            type="date"
                            value={editDate}
                            onChange={(e) => setEditDate(e.target.value)}
                            className="h-7 text-xs w-[130px]"
                          />
                          <div className="flex items-center gap-1">
                            <span className="text-[10px] text-muted-foreground shrink-0">Inicio</span>
                            <Input
                              type="time"
                              value={editTime}
                              onChange={(e) => setEditTime(e.target.value)}
                              className="h-7 text-xs w-[100px]"
                              step="60"
                            />
                          </div>
                          <div className="flex items-center gap-1">
                            <span className="text-[10px] text-muted-foreground shrink-0">Fin</span>
                            <Input
                              type="time"
                              value={editEndTime}
                              onChange={(e) => setEditEndTime(e.target.value)}
                              className="h-7 text-xs w-[100px]"
                              step="60"
                            />
                          </div>
                          {(editTime || editEndTime) && (
                            <span className="text-[10px] font-medium text-muted-foreground">
                              {formatTimeRange(editTime, editEndTime)}
                            </span>
                          )}
                          <Select value={editCourtId} onValueChange={setEditCourtId}>
                            <SelectTrigger className="h-7 w-[150px] text-xs">
                              <SelectValue placeholder="Cancha" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="none">Sin cancha</SelectItem>
                              {courts.map((court) => (
                                <SelectItem key={court.id} value={String(court.id)}>
                                  {court.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2"
                            onClick={() => handleSaveSchedule(match.id)}
                          >
                            <CheckIcon className="h-3 w-3" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2"
                            onClick={handleCancelEdit}
                          >
                            <XIcon className="h-3 w-3" />
                          </Button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-4 text-xs max-md:flex-wrap">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-semibold ${groupColor.badgeBg} ${groupColor.badgeText}`}
                          >
                            {groupName}
                          </span>
                          {match.match_date && match.start_time && (
                            <span className="font-medium text-muted-foreground">
                              {(() => {
                                const date = parseLocalDate(match.match_date);
                                const dayNames = [
                                  "domingo",
                                  "lunes",
                                  "martes",
                                  "miércoles",
                                  "jueves",
                                  "viernes",
                                  "sábado",
                                ];
                                const dayName = dayNames[date.getDay()].toUpperCase();
                                const courtName = match.court_id
                                  ? courtMap.get(match.court_id)
                                  : null;
                                const courtText = courtName ? ` - ${courtName}` : "";
                                return `${dayName} ${formatDate(match.match_date)} ${formatTimeRange(
                                  match.start_time,
                                  resolveMatchEndTime(
                                    match.start_time,
                                    match.end_time,
                                    groupDurationMinutes
                                  )
                                )}${courtText}`;
                              })()}
                            </span>
                          )}
                          {match.match_date && !match.start_time && (
                            <span className="font-medium text-muted-foreground">
                              {(() => {
                                const date = parseLocalDate(match.match_date);
                                const dayNames = [
                                  "domingo",
                                  "lunes",
                                  "martes",
                                  "miércoles",
                                  "jueves",
                                  "viernes",
                                  "sábado",
                                ];
                                const dayName = dayNames[date.getDay()].toUpperCase();
                                return `${dayName} ${formatDate(match.match_date)}`;
                              })()}
                            </span>
                          )}
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-6 px-2 ml-auto"
                            onClick={() => handleStartEdit(match)}
                          >
                            <PencilIcon className="h-3 w-3" />
                          </Button>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-medium ${
                              match.status === "finished"
                                ? "bg-green-100 text-green-700"
                                : match.status === "in_progress"
                                ? "bg-blue-100 text-blue-700"
                                : match.status === "cancelled"
                                ? "bg-red-100 text-red-700"
                                : "bg-gray-100 text-gray-700"
                            }`}
                          >
                            {match.status === "finished"
                              ? "Finalizado"
                              : match.status === "in_progress"
                              ? "En curso"
                              : match.status === "cancelled"
                              ? "Cancelado"
                              : "Programado"}
                          </span>
                        </div>
                      )}
                    </div>

                    <MatchResultForm
                      match={match}
                      team1Name={team1Name}
                      team2Name={team2Name}
                      hasSuperTiebreak={tournament.has_super_tiebreak}
                      setsToWin={setsToWinMatch(tournament.format)}
                      onSaved={load}
                      groupColor={{
                        bg: groupColor.bg,
                        text: groupColor.text,
                      }}
                      disabled={hasPlayoffs}
                      disabledMessage="No se pueden modificar los resultados de zona una vez generados los playoffs"
                      tournamentName={tournament.name}
                      showShareWhenFinished
                      instanceLabel="Grupos"
                    />
                  </div>
                );
              })}
            </div>
          );
        })()}
      </CardContent>

    </Card>
  );
}
