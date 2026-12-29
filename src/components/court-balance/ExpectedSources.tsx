import type { ExpectedBySource } from "@/lib/finance/settlement-match";

function pesos(cents: number) {
  return (cents / 100).toLocaleString("es-AR", { style: "currency", currency: "ARS" });
}

/** Canchas, clases, torneos y premios dentro de lo que debía entrar. */
export function ExpectedSources({ sources }: { sources?: ExpectedBySource }) {
  const prizes = sources?.prizesCents ?? 0;
  if (!sources || (sources.classesCents === 0 && sources.tournamentsCents === 0 && prizes === 0)) return null;
  return (
    <div className="text-xs text-muted-foreground">
      <p>Canchas {pesos(sources.courtsCents)}</p>
      {sources.classesCents > 0 ? <p>Clases {pesos(sources.classesCents)}</p> : null}
      {sources.tournamentsCents > 0 ? <p>Torneos {pesos(sources.tournamentsCents)}</p> : null}
      {prizes > 0 ? <p>Premios {pesos(-prizes)}</p> : null}
    </div>
  );
}
