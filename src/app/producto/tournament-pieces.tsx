import type { ReactNode } from "react";

/** Marcas ficticias. El producto inserta logos reales en cronograma, posiciones y resultado. */
const SPONSORS = [
  { name: "Lima", ink: "#3F6212" },
  { name: "Norte", ink: "#0C4A6E" },
  { name: "Sol", ink: "#92400E" },
  { name: "Río", ink: "#9D174D" },
] as const;

const SPONSORS_BOTTOM = [
  { name: "Pista", ink: "#1E3A8A" },
  { name: "Oeste", ink: "#7C2D12" },
  { name: "Sur", ink: "#134E4A" },
  { name: "Valle", ink: "#4C1D95" },
] as const;

function SponsorRow({ ads }: { ads: ReadonlyArray<{ name: string; ink: string }> }) {
  return (
    <div className="grid grid-cols-4 gap-1">
      {ads.map((ad) => (
        <span key={ad.name} className="flex h-6 items-center justify-center rounded bg-white px-0.5" style={{ color: ad.ink }}>
          <span className="text-[10px] font-black uppercase leading-none tracking-tight sm:text-[11px]">{ad.name}</span>
        </span>
      ))}
    </div>
  );
}

function Story({ label, children }: { label: string; children: ReactNode }) {
  return (
    <figure className="min-w-0" aria-label={label}>
      <div className="flex aspect-[9/15] flex-col overflow-hidden rounded-[1.15rem] bg-[#101826] p-2.5 text-cc-text shadow-[0_18px_40px_-28px_rgba(11,16,24,0.7)] ring-1 ring-cc-ink/10 sm:p-3">
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{children}</div>
        <p className="mt-2 shrink-0 text-center text-[10px] font-bold uppercase leading-tight tracking-[0.12em] text-cc-lime">
          Listo para
          <br />
          compartir
        </p>
      </div>
      <figcaption className="mt-2 text-center text-xs font-semibold text-cc-ink">{label}</figcaption>
    </figure>
  );
}

function PieceTitle({ kicker, title }: { kicker: string; title: string }) {
  return (
    <div className="flex items-start justify-between gap-2">
      <div className="min-w-0">
        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-cc-lime">{kicker}</p>
        <p className="font-display text-sm font-bold leading-tight">{title}</p>
      </div>
      <span className="mt-0.5 h-6 w-6 shrink-0 rounded-md bg-cc-lime" aria-hidden />
    </div>
  );
}

function SchedulePiece() {
  const matches = [
    ["20:00", "C2", "Ríos / Paz", "Luna / Vera"],
    ["21:30", "C2", "Sosa / Díaz", "Gómez / Ruiz"],
  ];
  return (
    <Story label="Cronograma">
      <PieceTitle kicker="Sábado" title="6ta Libre - Marzo" />
      <div className="mt-2">
        <SponsorRow ads={SPONSORS} />
      </div>
      <div className="mt-2 space-y-1.5">
        {matches.map(([time, court, a, b]) => (
          <div key={time} className="rounded-lg bg-white/[0.06] px-2 py-1.5">
            <p className="text-[10px] font-bold text-cc-lime">
              {time} · {court}
            </p>
            <p className="mt-0.5 text-[11px] font-semibold leading-tight">
              {a}
              <span className="font-medium text-cc-muted"> vs </span>
              {b}
            </p>
          </div>
        ))}
      </div>
      <div className="mt-auto pt-2">
        <SponsorRow ads={SPONSORS_BOTTOM} />
      </div>
    </Story>
  );
}

function StandingsPiece() {
  const rows = [
    ["1", "Ríos / Paz", "2"],
    ["2", "Luna / Vera", "1"],
    ["3", "Sosa / Díaz", "1"],
    ["4", "Gómez / Ruiz", "0"],
  ];
  return (
    <Story label="Posiciones">
      <PieceTitle kicker="Zona A" title="6ta Libre - Marzo" />
      <div className="mt-2">
        <SponsorRow ads={SPONSORS} />
      </div>
      <table className="mt-2 w-full text-left">
        <thead>
          <tr className="text-[9px] uppercase tracking-wider text-cc-muted">
            <th className="px-1 pb-1 font-semibold">#</th>
            <th className="px-1 pb-1 font-semibold">Pareja</th>
            <th className="px-1 pb-1 text-right font-semibold">G</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([pos, team, wins]) => (
            <tr key={pos} className="border-t border-white/10 text-[11px]">
              <td className="px-1 py-1 font-bold text-cc-lime">{pos}</td>
              <td className="px-1 py-1 font-semibold">{team}</td>
              <td className="px-1 py-1 text-right font-bold">{wins}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-auto pt-2">
        <SponsorRow ads={SPONSORS_BOTTOM} />
      </div>
    </Story>
  );
}

function ResultPiece() {
  return (
    <Story label="Resultado">
      <PieceTitle kicker="Cancha 2 · 20:00" title="6ta Libre - Marzo" />
      <div className="relative mt-2 flex flex-1 flex-col justify-end overflow-hidden rounded-lg bg-[#16301c] px-2 py-2">
        <div
          className="pointer-events-none absolute inset-0 opacity-80"
          aria-hidden
          style={{
            backgroundImage:
              "linear-gradient(90deg, transparent calc(50% - 1px), rgba(255,255,255,0.55) calc(50% - 1px), rgba(255,255,255,0.55) calc(50% + 1px), transparent calc(50% + 1px)), linear-gradient(transparent calc(50% - 1px), rgba(255,255,255,0.35) calc(50% - 1px), rgba(255,255,255,0.35) calc(50% + 1px), transparent calc(50% + 1px))",
          }}
        />
        <div className="relative">
          <p className="text-[11px] font-semibold leading-tight">Ríos / Paz</p>
          <p className="font-display text-2xl font-bold leading-none text-cc-lime">6-4 · 6-3</p>
          <p className="mt-1 text-[11px] font-semibold leading-tight">Luna / Vera</p>
        </div>
      </div>
      <div className="mt-2">
        <SponsorRow ads={SPONSORS} />
      </div>
    </Story>
  );
}

function RankingPiece() {
  const rows = [
    ["1", "M. González", "48"],
    ["2", "L. Ríos", "36"],
    ["3", "A. Paz", "31"],
    ["4", "C. Luna", "22"],
  ];
  return (
    <Story label="Ranking">
      <PieceTitle kicker="Puntos · 6ta" title="Ranking" />
      <ol className="mt-2 space-y-1.5">
        {rows.map(([pos, name, points]) => (
          <li key={pos} className="flex items-center gap-2 rounded-lg bg-white/[0.06] px-2 py-1.5">
            <span className="font-display w-4 text-sm font-bold text-cc-lime">{pos}</span>
            <span className="min-w-0 flex-1 truncate text-[11px] font-semibold">{name}</span>
            <span className="text-[11px] font-bold tabular-nums">{points}</span>
          </li>
        ))}
      </ol>
    </Story>
  );
}

const PIECES = [
  { id: "cronograma", Piece: SchedulePiece },
  { id: "posiciones", Piece: StandingsPiece },
  { id: "resultado", Piece: ResultPiece },
  { id: "ranking", Piece: RankingPiece },
];

/** Misma carga del torneo, cuatro piezas que el sistema ya exporta. */
export function TournamentPieces() {
  return (
    <div>
      <div className="mx-auto max-w-xl rounded-2xl border border-cc-lime-deep/30 bg-white px-4 py-3 shadow-[0_16px_40px_-32px_rgba(11,16,24,0.45)] sm:px-5">
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-cc-lime-deep">Una sola carga</p>
        <p className="font-display text-lg font-bold leading-tight">6ta Libre - Marzo</p>
        <p className="mt-1 text-sm leading-snug text-cc-slate">Sábado · Cancha 2 · 20:00 Ríos / Paz vs Luna / Vera · 21:30 Sosa / Díaz vs Gómez / Ruiz · 6-4 · 6-3</p>
      </div>

      <svg viewBox="0 0 100 16" preserveAspectRatio="none" className="mx-auto hidden h-8 w-full max-w-5xl lg:block" aria-hidden="true">
        {[12.5, 37.5, 62.5, 87.5].map((x) => (
          <g key={x}>
            <line x1="50" y1="0" x2={x} y2="16" stroke="rgba(79,122,14,0.35)" strokeWidth="0.6" />
            <line x1="50" y1="0" x2={x} y2="16" stroke="#4F7A0E" strokeWidth="0.45" strokeDasharray="1.2 1" className="cc-flow" />
          </g>
        ))}
      </svg>
      <div className="mx-auto my-2 h-6 w-px bg-cc-lime-deep/50 lg:hidden" aria-hidden />

      <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {PIECES.map(({ id, Piece }) => (
          <li key={id}>
            <Piece />
          </li>
        ))}
      </ul>
      <p className="mt-3 text-center text-xs leading-relaxed text-cc-slate">Quedan listas para copiar y compartir. La publicación la hace tu equipo.</p>
    </div>
  );
}
