"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { suggestedMatchMinutes } from "@/lib/americano/estimate";
import { americanoFinishError } from "@/lib/americano/standings";
import type { AmericanoBoard, AmericanoView } from "@/lib/americano/types";
import { AmericanoBoardView } from "@/components/americano/board";
import { CastScreenButton } from "@/components/cast-screen";
import { playersService } from "@/services";
import type { PlayerDTO } from "@/models/dto/player";
import { toast } from "sonner";

async function loadView(id: number): Promise<AmericanoView> {
  const response = await fetch(`/api/tournaments/${id}/americano`);
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || "No se pudo cargar el americano.");
  return body;
}

function toBoard(data: AmericanoView, name: string): AmericanoBoard {
  return {
    name,
    formatLabel: data.formatLabel,
    pointsTarget: data.pointsTarget,
    upcoming: data.matches
      .filter((match) => match.points1 == null)
      .slice(0, 4)
      .map((match) => ({
        courtName: match.courtName ?? "Cancha",
        start: match.start ?? "",
        side1: match.side1.names.join(" / "),
        side2: match.side2.names.join(" / "),
      })),
    standings: data.standings.slice(0, 8).map((row) => ({
      position: row.position,
      name: row.name,
      pointsFor: row.pointsFor,
    })),
  };
}

export default function AmericanoPanel({ tournamentId, name, canWrite }: { tournamentId: number; name: string; canWrite: boolean }) {
  const queryClient = useQueryClient();
  const view = useQuery({ queryKey: ["americano", tournamentId], queryFn: () => loadView(tournamentId) });
  const players = useQuery({ queryKey: ["players"], queryFn: () => playersService.getAll() as Promise<PlayerDTO[]> });
  const [search, setSearch] = useState("");
  const [partnerSearch, setPartnerSearch] = useState("");
  const [playerId, setPlayerId] = useState<number | null>(null);
  const [partnerId, setPartnerId] = useState<number | null>(null);
  const [points, setPoints] = useState<Record<number, { home: string; away: string }>>({});
  const [screen, setScreen] = useState(false);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["americano", tournamentId] });
    queryClient.invalidateQueries({ queryKey: ["tournament", tournamentId] });
  };

  const saveConfig = useMutation({
    mutationFn: async (payload: Record<string, unknown>) => {
      const response = await fetch(`/api/tournaments/${tournamentId}/americano`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || "No se pudo guardar.");
      return body as AmericanoView;
    },
    onSuccess: () => {
      toast.success("Configuración guardada.");
      refresh();
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "No se pudo guardar."),
  });

  const mutateView = (url: string, init: RequestInit, ok: string) =>
    fetch(url, init).then(async (response) => {
      const body = await response.json().catch(() => ({}));
      if (response.status === 409) {
        const proceed = window.confirm(body.error || "Hay una advertencia.");
        if (!proceed) return;
        const retry = await fetch(url, {
          ...init,
          body: JSON.stringify({ ...(init.body ? JSON.parse(String(init.body)) : {}), acknowledgeConflicts: true, confirmWarnings: true }),
        });
        const retried = await retry.json().catch(() => ({}));
        if (!retry.ok) throw new Error(retried.error || "No se pudo confirmar.");
      } else if (!response.ok) {
        throw new Error(body.error || "No se pudo completar.");
      }
      toast.success(ok);
      refresh();
    }).catch((error) => {
      toast.error(error instanceof Error ? error.message : "No se pudo completar.");
    });

  if (view.isLoading) return <p className="text-sm text-muted-foreground">Cargando americano…</p>;
  if (view.isError || !view.data) {
    return <p className="text-sm text-destructive">{view.error instanceof Error ? view.error.message : "No se pudo cargar."}</p>;
  }
  const data = view.data;
  const draft = data.status === "draft";
  const playing = data.status === "in_progress";
  const finishError = playing
    ? americanoFinishError(data.pointsTarget, data.matches.map((match) => ({
      courtName: match.courtName,
      start: match.start,
      side1: match.side1.names.join(" / "),
      side2: match.side2.names.join(" / "),
      points1: match.points1,
      points2: match.points2,
    })))
    : null;

  return (
    <div className={screen ? "fixed inset-0 z-50 overflow-hidden" : "grid gap-4"}>
      {screen ? (
        <AmericanoBoardView
          board={toBoard(data, name)}
          corner={<Button type="button" variant="outline" onClick={() => setScreen(false)}>Cerrar</Button>}
        />
      ) : (
        <>
          <Summary data={data} />
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={() => setScreen(true)}>Vista para pantalla</Button>
            <CastScreenButton storageKey={`americano-cast:${tournamentId}`} path={`/tv/americano/${tournamentId}`} />
            {canWrite && draft ? (
              <Button type="button" onClick={() => void mutateView(`/api/tournaments/${tournamentId}/americano/fixture`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }, "Fixture generado.")}>Generar fixture</Button>
            ) : null}
            {canWrite && draft ? (
              <Button type="button" variant="secondary" onClick={() => void mutateView(`/api/tournaments/${tournamentId}/americano/start`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }, "Torneo iniciado.")}>Iniciar torneo</Button>
            ) : null}
            {canWrite && playing ? (
              <Button type="button" variant="secondary" onClick={() => {
                if (finishError) {
                  toast.error(finishError);
                  return;
                }
                void mutateView(`/api/tournaments/${tournamentId}/americano/finish`, { method: "POST" }, "Torneo finalizado.");
              }}>Finalizar torneo</Button>
            ) : null}
          </div>
          {data.stale ? <p className="text-sm text-amber-700">La inscripción cambió después del fixture. Hay que generarlo de nuevo antes de iniciar.</p> : null}
          {data.warnings.map((warning) => <p key={warning} className="text-sm text-amber-700">{warning}</p>)}
          {canWrite && draft ? (
            <ConfigForm data={data} pending={saveConfig.isPending} onSave={(payload) => saveConfig.mutate(payload)} />
          ) : null}
          {draft ? (
            <Registration
              data={data}
              canWrite={canWrite}
              players={players.data ?? []}
              search={search}
              partnerSearch={partnerSearch}
              playerId={playerId}
              partnerId={partnerId}
              onSearch={setSearch}
              onPartnerSearch={setPartnerSearch}
              onPlayer={setPlayerId}
              onPartner={setPartnerId}
              onAdd={() => {
                if (data.format === "americano_pairs") {
                  if (!playerId || !partnerId) return;
                  void mutateView(`/api/tournaments/${tournamentId}/teams`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ player1_id: playerId, player2_id: partnerId }),
                  }, "Pareja inscripta.").catch((error) => toast.error(error instanceof Error ? error.message : "No se pudo inscribir."));
                  return;
                }
                if (!playerId) return;
                void mutateView(`/api/tournaments/${tournamentId}/americano/entries`, {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ playerId }),
                }, "Jugador inscripto.").catch((error) => toast.error(error instanceof Error ? error.message : "No se pudo inscribir."));
              }}
              onRemove={(entrant) => {
                if (data.format === "americano_pairs" && entrant.teamId != null) {
                  void mutateView(`/api/tournaments/${tournamentId}/teams`, {
                    method: "DELETE",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ team_id: entrant.teamId }),
                  }, "Pareja quitada.").catch((error) => toast.error(error instanceof Error ? error.message : "No se pudo quitar."));
                  return;
                }
                void mutateView(`/api/tournaments/${tournamentId}/americano/entries?playerId=${entrant.id}`, { method: "DELETE" }, "Jugador quitado.")
                  .catch((error) => toast.error(error instanceof Error ? error.message : "No se pudo quitar."));
              }}
            />
          ) : null}
          <MatchList
            data={data}
            canWrite={canWrite}
            canScore={canWrite && playing}
            points={points}
            onPoints={setPoints}
            onMove={(matchId, start, courtId) => {
              void mutateView(`/api/tournaments/${tournamentId}/americano/matches/${matchId}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ start, courtId }),
              }, "Partido movido.").catch((error) => toast.error(error instanceof Error ? error.message : "No se pudo mover."));
            }}
            onSave={(matchId, home, away) => {
              void mutateView(`/api/tournaments/${tournamentId}/americano/matches/${matchId}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ points1: Number(home), points2: Number(away) }),
              }, "Resultado guardado.").catch((error) => toast.error(error instanceof Error ? error.message : "Resultado inválido."));
            }}
          />
          <Standings data={data} />
        </>
      )}
    </div>
  );
}

function Summary({ data }: { data: AmericanoView }) {
  const rows = [
    ["Formato", data.formatLabel],
    ["Inscriptos", `${data.entrants.length}${data.maxEntries ? ` / ${data.maxEntries}` : ""}`],
    ["Canchas", String(data.courtIds.length)],
    ["Puntos a alcanzar", String(data.pointsTarget)],
    ["Rondas", data.roundsMode === "auto" ? `${data.autoRounds} automáticas` : String(data.rounds)],
    ["Partidos", data.current ? String(data.current.matches) : "—"],
    ["Por participante", data.current?.matchesPerParticipant ?? "—"],
    ["Duración por partido", `${data.matchMinutes} min`],
    ["Duración estimada", data.current?.label ?? "Todavía no se puede estimar"],
    ["Horario", data.startTime && data.current?.endTime ? `${data.startTime} a ${data.current.endTime}` : data.startTime ?? "Sin hora"],
  ];
  if (data.format === "americano_mixed") rows.splice(2, 0, ["Hombres / mujeres", `${data.men} / ${data.women}`]);
  return (
    <section className="grid gap-2 rounded-lg border p-4">
      <h2 className="text-lg font-semibold">{data.formatLabel}</h2>
      <dl className="grid gap-1 sm:grid-cols-2">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-3 text-sm">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="font-medium">{value}</dd>
          </div>
        ))}
      </dl>
      {data.full ? <p className="text-sm text-muted-foreground">Con el cupo completo: {data.full.label}{data.full.endTime && data.startTime ? `, de ${data.startTime} a ${data.full.endTime}` : ""}.</p> : null}
      <p className="text-sm">{data.availabilityNote}</p>
    </section>
  );
}

function ConfigForm({ data, pending, onSave }: { data: AmericanoView; pending: boolean; onSave: (payload: Record<string, unknown>) => void }) {
  const [pointsChoice, setPointsChoice] = useState(data.pointsTarget === 11 || data.pointsTarget === 15 || data.pointsTarget === 21 ? String(data.pointsTarget) : "custom");
  const [customPoints, setCustomPoints] = useState(data.pointsTarget);
  const [roundsMode, setRoundsMode] = useState(data.roundsMode);
  const [rounds, setRounds] = useState(data.rounds ?? data.autoRounds);
  const [transition, setTransition] = useState(data.transitionMinutes);
  const [matchMinutes, setMatchMinutes] = useState(data.matchMinutes);
  const [durationCustom, setDurationCustom] = useState(data.durationCustom);
  const [startDate, setStartDate] = useState(data.startDate ?? "");
  const [startTime, setStartTime] = useState(data.startTime ?? "19:00");
  const [maxEntries, setMaxEntries] = useState(data.maxEntries == null ? "" : String(data.maxEntries));
  const [fee, setFee] = useState(String(data.registrationFee ?? 0));
  const [courts, setCourts] = useState<number[]>(data.courtIds);
  const points = pointsChoice === "custom" ? customPoints : Number(pointsChoice);
  const suggestion = suggestedMatchMinutes(points);

  return (
    <form
      className="grid gap-3 rounded-lg border p-4"
      onSubmit={(event) => {
        event.preventDefault();
        onSave({
          pointsTarget: points,
          roundsMode,
          rounds: roundsMode === "custom" ? rounds : null,
          transitionMinutes: transition,
          matchMinutes,
          durationCustom,
          startDate,
          startTime,
          maxEntries,
          registrationFee: Number(fee) || 0,
          courtIds: courts,
        });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="grid gap-1 text-sm">
          Puntos a alcanzar
          <select className="h-9 rounded-md border bg-background px-2" value={pointsChoice} onChange={(event) => {
            const next = event.target.value;
            setPointsChoice(next);
            if (!durationCustom && next !== "custom") setMatchMinutes(suggestedMatchMinutes(Number(next)));
          }}>
            <option value="11">11</option>
            <option value="15">15</option>
            <option value="21">21</option>
            <option value="custom">Personalizado</option>
          </select>
        </label>
        {pointsChoice === "custom" ? (
          <label className="grid gap-1 text-sm">
            Cantidad
            <Input type="number" min={1} value={customPoints} onChange={(event) => {
              const next = Number(event.target.value);
              setCustomPoints(next);
              if (!durationCustom) setMatchMinutes(suggestedMatchMinutes(next));
            }} />
          </label>
        ) : null}
        <label className="grid gap-1 text-sm">
          Rondas
          <select className="h-9 rounded-md border bg-background px-2" value={roundsMode} onChange={(event) => setRoundsMode(event.target.value === "custom" ? "custom" : "auto")}>
            <option value="auto">Automáticas ({data.autoRounds || "—"})</option>
            <option value="custom">Personalizadas</option>
          </select>
        </label>
        {roundsMode === "custom" ? (
          <label className="grid gap-1 text-sm">
            Cantidad de rondas
            <Input type="number" min={1} value={rounds} onChange={(event) => setRounds(Number(event.target.value))} />
          </label>
        ) : null}
        <label className="grid gap-1 text-sm">
          Fecha
          <Input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
        </label>
        <label className="grid gap-1 text-sm">
          Hora de inicio
          <Input type="time" value={startTime} onChange={(event) => setStartTime(event.target.value)} />
        </label>
        <label className="grid gap-1 text-sm">
          Minutos por partido
          <Input type="number" min={5} value={matchMinutes} onChange={(event) => { setMatchMinutes(Number(event.target.value)); setDurationCustom(true); }} />
          {!durationCustom ? <span className="text-xs text-muted-foreground">Sugerido para {points} puntos: {suggestion} min.</span> : <span className="text-xs text-muted-foreground">Duración personalizada. Cambiar los puntos no la pisa.</span>}
        </label>
        <label className="grid gap-1 text-sm">
          Transición (min)
          <Input type="number" min={0} value={transition} onChange={(event) => setTransition(Number(event.target.value))} />
        </label>
        <label className="grid gap-1 text-sm">
          Cupo
          <Input value={maxEntries} onChange={(event) => setMaxEntries(event.target.value)} placeholder="Sin límite" />
        </label>
        <label className="grid gap-1 text-sm">
          Inscripción
          <Input type="number" min={0} value={fee} onChange={(event) => setFee(event.target.value)} />
        </label>
      </div>
      <div className="flex flex-wrap gap-3">
        {data.courts.map((court) => (
          <label key={court.id} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={courts.includes(court.id)}
              onChange={(event) => setCourts((current) => event.target.checked ? [...current, court.id] : current.filter((id) => id !== court.id))}
            />
            {court.name}
          </label>
        ))}
      </div>
      <Button type="submit" disabled={pending}>Guardar configuración</Button>
    </form>
  );
}

function Registration(props: {
  data: AmericanoView;
  canWrite: boolean;
  players: PlayerDTO[];
  search: string;
  partnerSearch: string;
  playerId: number | null;
  partnerId: number | null;
  onSearch: (value: string) => void;
  onPartnerSearch: (value: string) => void;
  onPlayer: (id: number) => void;
  onPartner: (id: number) => void;
  onAdd: () => void;
  onRemove: (entrant: AmericanoView["entrants"][number]) => void;
}) {
  const options = useMemo(() => props.players.filter((player) => {
    const name = `${player.first_name} ${player.last_name}`.toLowerCase();
    return name.includes(props.search.toLowerCase());
  }).slice(0, 20), [props.players, props.search]);
  const partners = useMemo(() => props.players.filter((player) => {
    const name = `${player.first_name} ${player.last_name}`.toLowerCase();
    return player.id !== props.playerId && name.includes(props.partnerSearch.toLowerCase());
  }).slice(0, 20), [props.players, props.partnerSearch, props.playerId]);
  return (
    <section className="grid gap-3 rounded-lg border p-4">
      <h3 className="font-medium">{props.data.format === "americano_pairs" ? "Parejas" : "Jugadores"}</h3>
      {props.canWrite ? (
        <div className="grid gap-2 sm:grid-cols-2">
          <Label className="grid gap-1">
            Jugador
            <Input value={props.search} onChange={(event) => props.onSearch(event.target.value)} placeholder="Buscar" />
            <select className="h-9 rounded-md border bg-background px-2" value={props.playerId ?? ""} onChange={(event) => props.onPlayer(Number(event.target.value))}>
              <option value="">Elegir</option>
              {options.map((player) => <option key={player.id} value={player.id}>{player.first_name} {player.last_name}</option>)}
            </select>
          </Label>
          {props.data.format === "americano_pairs" ? (
            <Label className="grid gap-1">
              Compañero
              <Input value={props.partnerSearch} onChange={(event) => props.onPartnerSearch(event.target.value)} placeholder="Buscar" />
              <select className="h-9 rounded-md border bg-background px-2" value={props.partnerId ?? ""} onChange={(event) => props.onPartner(Number(event.target.value))}>
                <option value="">Elegir</option>
                {partners.map((player) => <option key={player.id} value={player.id}>{player.first_name} {player.last_name}</option>)}
              </select>
            </Label>
          ) : null}
          <Button type="button" onClick={props.onAdd}>Inscribir</Button>
        </div>
      ) : null}
      <ul className="grid gap-1 text-sm">
        {props.data.entrants.map((entrant) => (
          <li key={`${entrant.teamId ?? "p"}-${entrant.id}`} className="flex items-center justify-between gap-2">
            <span>{entrant.name}{entrant.gender === "male" ? " · H" : entrant.gender === "female" ? " · M" : ""}</span>
            {props.canWrite ? <Button type="button" variant="ghost" size="sm" onClick={() => props.onRemove(entrant)}>Quitar</Button> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

function MatchList({ data, canWrite, canScore, points, onPoints, onSave, onMove }: {
  data: AmericanoView;
  canWrite: boolean;
  canScore: boolean;
  points: Record<number, { home: string; away: string }>;
  onPoints: (value: Record<number, { home: string; away: string }>) => void;
  onSave: (matchId: number, home: string, away: string) => void;
  onMove: (matchId: number, start: string, courtId: number) => void;
}) {
  if (data.matches.length === 0) return <p className="text-sm text-muted-foreground">Todavía no hay fixture.</p>;
  return (
    <section className="grid gap-2">
      <h3 className="font-medium">Partidos</h3>
      {data.matches.map((match, index) => {
        const draft = points[match.id ?? index] ?? { home: match.points1 == null ? "" : String(match.points1), away: match.points2 == null ? "" : String(match.points2) };
        return (
          <article key={`${match.id ?? "preview"}-${match.round}-${index}`} className="grid gap-2 rounded-lg border p-3 text-sm sm:grid-cols-[8rem_1fr_auto]">
            <div>
              <p>Ronda {match.round} · Tanda {match.wave}</p>
              <p className="text-muted-foreground">{match.start ?? "—"} · {match.courtName ?? "Sin cancha"}</p>
            </div>
            <p>{match.side1.names.join(" / ")} vs {match.side2.names.join(" / ")}</p>
            {canWrite && data.status !== "finished" && match.id != null && match.points1 == null ? (
              <form className="flex items-center gap-2" onSubmit={(event) => {
                event.preventDefault();
                const form = new FormData(event.currentTarget);
                onMove(match.id!, String(form.get("start") ?? match.start ?? ""), Number(form.get("court")));
              }}>
                <Input name="start" type="time" defaultValue={match.start ?? ""} className="w-28" />
                <select name="court" defaultValue={match.courtId ?? ""} className="h-9 rounded-md border bg-background px-2">
                  {data.courts.map((court) => <option key={court.id} value={court.id}>{court.name}</option>)}
                </select>
                <Button type="submit" size="sm" variant="outline">Mover</Button>
              </form>
            ) : null}
            {canScore && match.id != null ? (
              <form className="flex items-center gap-2" onSubmit={(event) => { event.preventDefault(); onSave(match.id!, draft.home, draft.away); }}>
                <Input className="w-16" inputMode="numeric" value={draft.home} onChange={(event) => onPoints({ ...points, [match.id!]: { ...draft, home: event.target.value } })} />
                <Input className="w-16" inputMode="numeric" value={draft.away} onChange={(event) => onPoints({ ...points, [match.id!]: { ...draft, away: event.target.value } })} />
                <Button type="submit" size="sm">Cargar</Button>
              </form>
            ) : (
              <p className="font-medium">{match.points1 == null ? "Pendiente" : `${match.points1}-${match.points2}`}</p>
            )}
          </article>
        );
      })}
    </section>
  );
}

function Standings({ data }: { data: AmericanoView }) {
  const [mode, setMode] = useState<"all" | "men" | "women">("all");
  const rows = mode === "men" ? data.standingsMen : mode === "women" ? data.standingsWomen : data.standings;
  return (
    <section className="grid gap-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-medium">Clasificación</h3>
        {data.format === "americano_mixed" ? (
          <div className="flex gap-2 text-sm">
            <Button type="button" variant={mode === "all" ? "default" : "outline"} size="sm" onClick={() => setMode("all")}>General</Button>
            <Button type="button" variant={mode === "men" ? "default" : "outline"} size="sm" onClick={() => setMode("men")}>Masculina</Button>
            <Button type="button" variant={mode === "women" ? "default" : "outline"} size="sm" onClick={() => setMode("women")}>Femenina</Button>
          </div>
        ) : null}
      </div>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-muted-foreground">
            <th>#</th><th>{data.format === "americano_pairs" ? "Pareja" : "Jugador"}</th><th>PJ</th><th>PG</th><th>PP</th><th>PF</th><th>PC</th><th>Dif</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td>{row.position}</td><td>{row.name}</td><td>{row.played}</td><td>{row.wins}</td><td>{row.losses}</td><td>{row.pointsFor}</td><td>{row.pointsAgainst}</td><td>{row.diff}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

