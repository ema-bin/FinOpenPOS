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
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Loader2Icon, PencilIcon, CheckIcon, XIcon, TrashIcon, PlayIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { MatchResultForm } from "@/components/match-result-form";
import { setsToWinMatch } from "@/lib/tournament-format";
import { formatDate, formatTimeRange, resolveMatchEndTime } from "@/lib/date-utils";
import { playoffMatchDurationMinutes } from "@/lib/playoff-match-duration";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import type { PlayoffRow, TournamentDTO } from "@/models/dto/tournament";
import type { MatchStatus } from "@/models/db/tournament";
import type { CourtDTO } from "@/models/dto/court";
import { tournamentsService, tournamentMatchesService } from "@/services";
import { isGroupTestToolsEnabledClient } from "@/lib/group-test-tools";

// Using Pick from TournamentDTO and MatchDTO
type Match = NonNullable<PlayoffRow["match"]>;

function teamLabel(team: Match["team1"]) {
  if (!team) return "Equipo";
  if (team.display_name) return team.display_name;
  return `${team.player1?.first_name ?? ""} ${team.player1?.last_name ?? ""} / ${
    team.player2?.first_name ?? ""
  } ${team.player2?.last_name ?? ""}`;
}

// Función para obtener el color de la ronda
function getRoundColor(round: string): { bg: string; text: string; border: string; badgeBg: string; badgeText: string } {
  const roundColors: Record<string, { bg: string; text: string; border: string; badgeBg: string; badgeText: string }> = {
    "16avos": { bg: "bg-blue-50", text: "text-blue-700", border: "border-blue-200", badgeBg: "bg-blue-100", badgeText: "text-blue-800" },
    "octavos": { bg: "bg-green-50", text: "text-green-700", border: "border-green-200", badgeBg: "bg-green-100", badgeText: "text-green-800" },
    "cuartos": { bg: "bg-pink-50", text: "text-pink-700", border: "border-pink-200", badgeBg: "bg-pink-100", badgeText: "text-pink-800" },
    "semifinal": { bg: "bg-orange-50", text: "text-orange-700", border: "border-orange-200", badgeBg: "bg-orange-100", badgeText: "text-orange-800" },
    "final": { bg: "bg-purple-50", text: "text-purple-700", border: "border-purple-200", badgeBg: "bg-purple-100", badgeText: "text-purple-800" },
  };
  
  return roundColors[round] || { bg: "bg-gray-50", text: "text-gray-700", border: "border-gray-200", badgeBg: "bg-gray-100", badgeText: "text-gray-800" };
}

// Fetch function para React Query
async function fetchTournamentPlayoffs(tournamentId: number): Promise<PlayoffRow[]> {
  return tournamentsService.getPlayoffs(tournamentId);
}

export default function PlayoffsTab({
  tournament,
}: {
  tournament: Pick<
    TournamentDTO,
    "id" | "has_super_tiebreak" | "status" | "match_duration" | "match_duration_quarters_onwards" | "format"
  >;
}) {
  const queryClient = useQueryClient();
  const playoffDurationMinutes = playoffMatchDurationMinutes(
    tournament.match_duration_quarters_onwards ?? tournament.match_duration ?? 60
  );
  const [editingMatchId, setEditingMatchId] = useState<number | null>(null);
  const [editDate, setEditDate] = useState<string>("");
  const [editTime, setEditTime] = useState<string>("");
  const [editEndTime, setEditEndTime] = useState<string>("");
  const [editCourtId, setEditCourtId] = useState<string>("none");
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [simulatingResults, setSimulatingResults] = useState(false);
  const [finishingTournament, setFinishingTournament] = useState(false);
  const [finishError, setFinishError] = useState<string | null>(null);
  const groupTestToolsEnabled = isGroupTestToolsEnabledClient();

  // React Query para compartir cache con GroupsTab y PlayoffsViewTab
  const {
    data: rows = [],
    isLoading: loading,
    refetch: refetchPlayoffs,
  } = useQuery({
    queryKey: ["tournament-playoffs", tournament.id], // Mismo key que GroupsTab y PlayoffsViewTab
    queryFn: () => fetchTournamentPlayoffs(tournament.id),
    staleTime: 1000 * 30, // 30 segundos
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

  // Función load ahora solo invalida cache
  const load = () => {
    queryClient.invalidateQueries({ queryKey: ["tournament-playoffs", tournament.id] });
  };

  const handleStartEditSchedule = (matchId: number) => {
    const row = rows.find(r => r.match?.id === matchId);
    if (row?.match) {
      setEditingMatchId(matchId);
      setEditDate(row.match.match_date ? row.match.match_date.split("T")[0] : "");
      const start = row.match.start_time || "";
      setEditTime(start);
      setEditEndTime(
        resolveMatchEndTime(start, row.match.end_time, playoffDurationMinutes) || ""
      );
      setEditCourtId(row.match.court_id ? String(row.match.court_id) : "none");
    }
  };

  const handleCancelEditSchedule = () => {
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
        resolveMatchEndTime(editTime, null, playoffDurationMinutes) ||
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
      load(); // load() ahora invalida cache
    } catch (err: any) {
      console.error(err);
      alert(err.message || "Error al actualizar horario");
    }
  };

  const handleSimulateResults = async () => {
    if (!confirm("¿Estás seguro de simular resultados para todos los partidos de playoffs? Esto sobrescribirá cualquier resultado existente y procesará los partidos en orden de ronda.")) {
      return;
    }

    try {
      setSimulatingResults(true);
      const response = await fetch(`/api/tournaments/${tournament.id}/simulate-playoff-results`, {
        method: "POST",
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        alert(errorData.error || "Error al simular resultados");
        return;
      }

      const data = await response.json();
      alert(data.message || "Resultados simulados exitosamente");
      load(); // Recargar los datos
    } catch (err: any) {
      console.error(err);
      alert(err.message || "Error al simular resultados");
    } finally {
      setSimulatingResults(false);
    }
  };

  const handleDeletePlayoffs = async () => {
    try {
      setDeleting(true);
      const res = await fetch(`/api/tournaments/${tournament.id}/playoffs`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        alert(errorData.error || "Error al eliminar playoffs");
        return;
      }
      setShowDeleteDialog(false);
      load();
      // Recargar la página para actualizar el estado en otros tabs
      window.location.reload();
    } catch (err) {
      console.error(err);
      alert("Error al eliminar playoffs");
    } finally {
      setDeleting(false);
    }
  };

  const handleFinishTournament = async () => {
    try {
      setFinishError(null);
      setFinishingTournament(true);
      await tournamentsService.finish(tournament.id);
      queryClient.invalidateQueries({ queryKey: ["tournament", tournament.id] });
      queryClient.invalidateQueries({ queryKey: ["tournament-playoffs", tournament.id] });
    } catch (error: any) {
      console.error("Error finishing tournament:", error);
      setFinishError(
        error instanceof Error ? error.message : "Error al finalizar el torneo"
      );
    } finally {
      setFinishingTournament(false);
    }
  };

  if (loading) {
    return (
      <div className="h-[200px] flex items-center justify-center">
        <Loader2Icon className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  if (!rows || rows.length === 0) {
    return (
      <Card className="border-none shadow-none p-0">
        <CardHeader className="px-0 pt-0">
          <CardTitle>Playoffs</CardTitle>
          <CardDescription>
            Todavía no hay cuadro armado. Cerrá la fase de grupos para generar
            los cruces automáticamente.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  // Organizar rondas en orden para mostrar en badges
  const roundOrder: Record<string, number> = {
    "16avos": 1,
    "octavos": 2,
    "cuartos": 3,
    "semifinal": 4,
    "final": 5,
  };

  const getRoundLabel = (round: string): string => {
    const labels: Record<string, string> = {
      "16avos": "16avos de Final",
      "octavos": "Octavos de Final",
      "cuartos": "Cuartos de Final",
      "semifinal": "Semifinal",
      "final": "Final",
    };
    return labels[round] || round;
  };

  // Obtener todos los matches y ordenarlos por ronda y posición del bracket
  // Esto asegura que los byes aparezcan en el orden correcto del bracket
  const allMatches = rows
    .filter(r => r.match !== null)
    .map(r => ({ ...r, match: r.match! }))
    .sort((a, b) => {
      // Primero por ronda (16avos, octavos, cuartos, semifinal, final)
      const roundCompare = (roundOrder[a.round] || 99) - (roundOrder[b.round] || 99);
      if (roundCompare !== 0) return roundCompare;
      
      // Luego por posición en el bracket (asegurar que bracket_pos esté definido)
      const posA = a.bracket_pos ?? 999;
      const posB = b.bracket_pos ?? 999;
      return posA - posB;
    });

  return (
    <Card className="border-none shadow-none p-0 space-y-4">
      <CardHeader className="px-0 pt-0">
        <div className="flex items-center justify-between max-md:flex-col max-md:items-stretch max-md:gap-3">
          <div>
            <CardTitle>Playoffs</CardTitle>
            <CardDescription>
              Cargá resultados set por set. Los partidos están ordenados por horario.
            </CardDescription>
          </div>
          {rows.length > 0 && (
            <div className="flex flex-col items-end gap-2 max-md:items-stretch">
              {groupTestToolsEnabled && (
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleSimulateResults}
                    disabled={simulatingResults}
                  >
                    {simulatingResults ? (
                      <>
                        <Loader2Icon className="h-4 w-4 animate-spin mr-2" />
                        Simulando...
                      </>
                    ) : (
                      <>
                        <PlayIcon className="h-4 w-4 mr-2" />
                        Simular Resultados
                      </>
                    )}
                  </Button>
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => setShowDeleteDialog(true)}
                    disabled={deleting}
                  >
                    {deleting ? (
                      <>
                        <Loader2Icon className="h-4 w-4 animate-spin mr-2" />
                        Eliminando...
                      </>
                    ) : (
                      <>
                        <TrashIcon className="h-4 w-4 mr-2" />
                        Eliminar Playoffs
                      </>
                    )}
                  </Button>
                </div>
              )}
              {tournament.status === "in_progress" && (
                <div className="flex flex-col items-end gap-1">
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={handleFinishTournament}
                    disabled={finishingTournament}
                  >
                    {finishingTournament && (
                      <Loader2Icon className="mr-2 h-4 w-4 animate-spin" />
                    )}
                    Finalizar torneo
                  </Button>
                  {finishError && (
                    <p className="text-xs text-destructive">{finishError}</p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </CardHeader>

      <CardContent className="px-0 space-y-3">
        {allMatches.map((row) => {
          const match = row.match;
          if (!match) return null;

          const team1Name = teamLabel(match.team1);
          const team2Name = teamLabel(match.team2);
          const isEditing = editingMatchId === match.id;
          const roundColor = getRoundColor(row.round);
          
          // Determinar si el match usa super tiebreak
          const hasSuperTiebreak = (row.round === "cuartos" || row.round === "semifinal" || row.round === "final")
            ? false
            : tournament.has_super_tiebreak;

          return (
            <div
              key={match.id}
              className={`border rounded-lg shadow-sm overflow-hidden ${roundColor.border}`}
            >
              {/* Header con ronda, fecha, hora y estado */}
              <div className={`${roundColor.bg} border-b px-4 py-2`}>
                {isEditing ? (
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
                      onClick={handleCancelEditSchedule}
                    >
                      <XIcon className="h-3 w-3" />
                    </Button>
                  </div>
                ) : (
                  <div className="flex items-center gap-4 text-xs flex-wrap">
                    <Badge variant="outline" className={`text-[10px] ${roundColor.badgeBg} ${roundColor.badgeText} border-current`}>
                      {getRoundLabel(row.round)} - {row.bracket_pos}
                    </Badge>
                    {match.match_date && (
                      <span className="font-medium text-muted-foreground">
                        📅 {formatDate(match.match_date)}
                      </span>
                    )}
                    {match.start_time && (
                      <span className="text-muted-foreground">
                        🕐{" "}
                        {formatTimeRange(
                          match.start_time,
                          resolveMatchEndTime(
                            match.start_time,
                            match.end_time,
                            playoffDurationMinutes
                          )
                        )}
                        {match.court_id && courtMap.get(match.court_id) && (
                          <span className="ml-1">- {courtMap.get(match.court_id)}</span>
                        )}
                      </span>
                    )}
                    {(!match.team1 || !match.team2) && !match.match_date && (
                      <span className="text-muted-foreground italic">
                        BYE
                      </span>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 px-2 ml-auto"
                      onClick={() => handleStartEditSchedule(match.id)}
                    >
                      <PencilIcon className="h-3 w-3" />
                    </Button>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-medium ${
                      match.status === "finished" 
                        ? "bg-green-100 text-green-700" 
                        : match.status === "in_progress"
                        ? "bg-blue-100 text-blue-700"
                        : match.status === "cancelled"
                        ? "bg-red-100 text-red-700"
                        : "bg-gray-100 text-gray-700"
                    }`}>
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
              
              {/* Formulario de resultado */}
              {match.team1 && match.team2 ? (
                <MatchResultForm
                  key={match.id}
                  match={match}
                  team1Name={team1Name}
                  team2Name={team2Name}
                  hasSuperTiebreak={hasSuperTiebreak}
                  setsToWin={setsToWinMatch(tournament.format)}
                  groupColor={{ bg: roundColor.bg, text: roundColor.text }}
                  onSaved={() => {
                    load();
                  }}
                  showShareWhenFinished
                  instanceLabel={getRoundLabel(row.round)}
                />
              ) : match.team1 || match.team2 ? (
                // Es un bye: mostrar el equipo con bye con el mismo formato que un match real
                <div className={`p-4 ${roundColor.bg} min-h-[120px] flex items-center justify-center`}>
                  <div className="text-center w-full">
                    <p className={`text-sm font-semibold ${roundColor.text} mb-2`}>
                      BYE
                    </p>
                    <div className={`border rounded-md p-3 mb-2 bg-white/50 ${roundColor.border}`}>
                      <p className={`text-base font-medium ${roundColor.text}`}>
                        {match.team1 ? team1Name : team2Name}
                      </p>
                    </div>
                    <p className={`text-xs ${roundColor.text} opacity-75`}>
                      Pasa directo a la siguiente ronda
                    </p>
                  </div>
                </div>
              ) : (
                <div className={`p-4 ${roundColor.bg}`}>
                  <p className={`text-sm ${roundColor.text}`}>
                    Este match aún no tiene ambos equipos asignados. Esperá a que se completen los matches anteriores.
                  </p>
                </div>
              )}
            </div>
          );
        })}
      </CardContent>

      {groupTestToolsEnabled && (
      <Dialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirmar eliminación de playoffs</DialogTitle>
            <DialogDescription>
              ¿Estás seguro de que deseas eliminar todos los playoffs? Esta acción eliminará:
              <ul className="list-disc list-inside mt-2 space-y-1">
                <li>Todos los partidos de playoffs</li>
                <li>Todos los resultados cargados</li>
                <li>Todo el cuadro de playoffs</li>
              </ul>
              <p className="mt-2 font-semibold text-amber-600">
                Esta acción no se puede deshacer. Podrás volver a generar los playoffs desde la fase de grupos.
              </p>
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowDeleteDialog(false)}
              disabled={deleting}
            >
              Cancelar
            </Button>
            <Button variant="destructive" onClick={handleDeletePlayoffs} disabled={deleting}>
              {deleting ? (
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
      )}
    </Card>
  );
}
