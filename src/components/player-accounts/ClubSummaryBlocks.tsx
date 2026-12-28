import type { ReactNode } from "react";
import Link from "next/link";
import { WEEKDAY_LABELS } from "@/lib/class-time";
import { formatDebtAmount } from "@/lib/debt-reminder-message";
import { longDate } from "@/lib/public-portal/dates";
import type { PlayerClubSummary, SummaryBlock, SummaryTournament } from "@/lib/player-accounts/club-summary-core";

const ROUND_LABELS: Record<string, string> = {
  champion: "Campeón",
  final: "Final",
  semifinal: "Semifinal",
  cuartos: "Cuartos",
  octavos: "Octavos",
  "16avos": "16avos",
  groups: "Fase de grupos",
};

function shortDate(date: string): string {
  const [year, month, day] = date.split("-");
  return `${day}/${month}/${year}`;
}

function formatPoints(points: number): string {
  return points.toLocaleString("es-AR", { maximumFractionDigits: 1 });
}

function tournamentDetail(row: SummaryTournament): string {
  const parts = [row.startDate ? shortDate(row.startDate) : "Fecha a confirmar"];
  if (row.isSubstitute) parts.push("Suplente");
  if (row.roundReached) parts.push(ROUND_LABELS[row.roundReached] ?? row.roundReached);
  if (row.points != null) parts.push(`${formatPoints(row.points)} pts`);
  if (!row.finished) parts.push(row.status === "in_progress" || row.status === "playoffs_ready" ? "En juego" : "Inscripto");
  return parts.join(" · ");
}

function Block<T>({ title, block, children }: { title: string; block: SummaryBlock<T>; children: (data: T) => ReactNode }) {
  if (block.state === "off") return null;
  return (
    <section className="min-w-0 rounded-2xl border border-white/10 bg-[#111827] p-4">
      <h4 className="text-sm font-semibold text-slate-200">{title}</h4>
      <div className="mt-2 space-y-2 text-sm text-slate-300">
        {block.state === "ok" ? children(block.data) : <p className="text-amber-300">No pudimos leer este dato. Probá de nuevo más tarde.</p>}
      </div>
    </section>
  );
}

function Row({ title, detail, value }: { title: string; detail?: string; value?: string }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="break-words text-slate-100">{title}</p>
        {detail ? <p className="text-xs text-slate-400">{detail}</p> : null}
      </div>
      {value ? <span className="shrink-0 font-medium text-slate-100">{value}</span> : null}
    </div>
  );
}

export function ClubSummaryBlocks({ summary }: { summary: PlayerClubSummary }) {
  return (
    <div className="mt-4 grid gap-3 md:grid-cols-2">
      <Block title="Próximos turnos" block={summary.bookings}>
        {(bookings) => (
          <>
            {bookings.length === 0 ? <p className="text-slate-400">No tenés turnos reservados.</p> : null}
            {bookings.map((row) => (
              <Row key={row.slotId} title={`${longDate(row.date)}, ${row.startTime} a ${row.endTime}`} detail={row.courtName} />
            ))}
            <Link href="/mis-turnos" className="inline-flex min-h-11 items-center text-lime-300">
              Ver mis turnos
            </Link>
          </>
        )}
      </Block>

      <Block title="Créditos de packs" block={summary.packs}>
        {({ credits, packs }) => (
          <>
            <p>
              <span className="text-2xl font-semibold text-lime-300">{credits}</span>{" "}
              {credits === 1 ? "crédito disponible" : "créditos disponibles"}
            </p>
            {packs.map((pack) => (
              <Row
                key={pack.id}
                title={pack.name}
                detail={`Comprado el ${shortDate(pack.soldAt)}`}
                value={`${pack.remaining} de ${pack.credits}`}
              />
            ))}
          </>
        )}
      </Block>

      <Block title="Ranking y torneos" block={summary.tournaments}>
        {({ year, rankings, tournaments, totalTournaments }) => (
          <>
            {rankings.map((row) => (
              <Row
                key={row.categoryName}
                title={`${row.categoryName} · ${year}`}
                detail={row.position ? `Puesto ${row.position} de ${row.totalPlayers}` : "Todavía sin puntos este año"}
                value={`${formatPoints(row.points)} pts`}
              />
            ))}
            {tournaments.length === 0 ? <p className="text-slate-400">Todavía no jugaste torneos en este complejo.</p> : null}
            {tournaments.map((row) => (
              <Row key={row.id} title={row.name} detail={tournamentDetail(row)} />
            ))}
            {totalTournaments > tournaments.length ? (
              <p className="text-xs text-slate-400">
                Mostramos {tournaments.length} de {totalTournaments} torneos.
              </p>
            ) : null}
          </>
        )}
      </Block>

      <Block title="Mis clases" block={summary.classes}>
        {(classes) => (
          <>
            {classes.length === 0 ? <p className="text-slate-400">No estás anotado en clases.</p> : null}
            {classes.map((row) => (
              <Row
                key={row.id}
                title={`${WEEKDAY_LABELS[row.weekday] ?? ""} ${row.startTime} a ${row.endTime}`}
                detail={[row.name, row.professorName, row.courtName].filter(Boolean).join(" · ")}
              />
            ))}
          </>
        )}
      </Block>

      <Block title="Saldo pendiente" block={summary.debt}>
        {({ total, items }) =>
          items.length === 0 ? (
            <p className="text-slate-400">No tenés saldo pendiente registrado.</p>
          ) : (
            <>
              <p className="text-2xl font-semibold text-amber-300">{formatDebtAmount(total)}</p>
              {items.map((item, index) => (
                <Row key={`${item.kind}-${index}`} title={item.label} value={formatDebtAmount(item.amount)} />
              ))}
              <p className="text-xs text-slate-400">Si algo no coincide, consultalo con el complejo.</p>
            </>
          )
        }
      </Block>
    </div>
  );
}
