import type { AmericanoBoard } from "@/lib/americano/types";
import type { ReactNode } from "react";

export function AmericanoBoardView({ board, corner }: { board: AmericanoBoard; corner?: ReactNode }) {
  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[#101010] text-white" style={{ containerType: "size" }}>
      <div className="flex items-start justify-between gap-[2cqw] px-[4cqw] pt-[3.2cqw]">
        <div className="min-w-0">
          <p className="text-[2cqw] font-semibold uppercase tracking-wide text-[var(--signage-accent)]">{board.formatLabel}</p>
          <h1 className="truncate text-[4.6cqw] font-black uppercase leading-[0.95]">{board.name}</h1>
          <p className="mt-[0.5cqw] text-[2.2cqw] text-white/80">A {board.pointsTarget} puntos</p>
        </div>
        {corner ? <div className="flex shrink-0 gap-2">{corner}</div> : null}
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-2 gap-[3cqw] px-[4cqw] pb-[3cqw] pt-[2cqw]">
        <section className="min-w-0">
          <h2 className="mb-[1.2cqw] text-[2.4cqw] font-bold">Próximos</h2>
          {board.upcoming.length === 0 ? <p className="text-[2cqw] text-white/70">No quedan partidos.</p> : null}
          {board.upcoming.map((match, index) => (
            <p key={`${match.start}-${index}`} className="mb-[1cqw] text-[2.15cqw] leading-tight">
              <span className="text-[var(--signage-accent)]">{match.courtName}</span>
              {match.start ? ` · ${match.start}` : ""} · {match.side1} vs {match.side2}
            </p>
          ))}
        </section>
        <section className="min-w-0">
          <h2 className="mb-[1.2cqw] text-[2.4cqw] font-bold">Clasificación</h2>
          {board.standings.length === 0 ? <p className="text-[2cqw] text-white/70">Todavía no hay resultados.</p> : null}
          {board.standings.map((row) => (
            <p key={`${row.position}-${row.name}`} className="text-[2.15cqw] leading-tight">
              {row.position}. {row.name} · {row.pointsFor}
            </p>
          ))}
        </section>
      </div>
    </div>
  );
}
