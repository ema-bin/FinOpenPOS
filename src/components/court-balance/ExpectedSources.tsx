import type { ExpectedBySource } from "@/lib/finance/settlement-match";

function pesos(cents: number) {
  return (cents / 100).toLocaleString("es-AR", { style: "currency", currency: "ARS" });
}

/** Canchas, clases y torneos dentro de lo que debía entrar. Sin clases ni torneos no agrega nada. */
export function ExpectedSources({ sources }: { sources?: ExpectedBySource }) {
  if (!sources || (sources.classesCents === 0 && sources.tournamentsCents === 0)) return null;
  return (
    <div className="text-xs text-muted-foreground">
      <p>Canchas {pesos(sources.courtsCents)}</p>
      <p>Clases {pesos(sources.classesCents)}</p>
      <p>Torneos {pesos(sources.tournamentsCents)}</p>
    </div>
  );
}
