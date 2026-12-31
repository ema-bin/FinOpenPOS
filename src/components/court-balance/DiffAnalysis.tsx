"use client";

import { useMutation } from "@tanstack/react-query";
import { Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { DiffExplanation } from "@/lib/finance/diff-analysis";
import type { CrossingSlot, CrossingTransfer, MethodCrossing } from "@/lib/finance/diff-crossing";
import { cn } from "@/lib/utils";

type AnalyzeResponse = {
  date: string;
  model: string;
  crossings: MethodCrossing[];
  explanation: DiffExplanation | null;
  aiError: string | null;
};

function pesos(cents: number) {
  return (cents / 100).toLocaleString("es-AR", { style: "currency", currency: "ARS" });
}

function transferText(row: CrossingTransfer, seatCents: number) {
  return row.montoCents === seatCents ? row.hora : `${row.hora} (${pesos(row.montoCents)})`;
}

function transfersText(turno: CrossingSlot) {
  if (turno.transferencias.length === 0) return "Ninguna";
  const seatCents = turno.esperadoCents / turno.pagosEsperados;
  return turno.transferencias.map((row) => transferText(row, seatCents)).join(", ");
}

function CrossingBlock({ crossing }: { crossing: MethodCrossing }) {
  const open = crossing.turnos.filter((turno) => turno.diferenciaCents !== 0);
  const openCharges = crossing.otrosCargos.filter((charge) => charge.transferencia == null);
  const expectedCount = crossing.turnos.reduce((sum, turno) => sum + turno.pagosEsperados, 0) + crossing.otrosCargos.length;
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold">
        {crossing.medioPago}: {crossing.diferenciaCents < 0 ? "faltan" : "sobran"} {pesos(Math.abs(crossing.diferenciaCents))}
      </h3>
      <ul className="space-y-1 text-sm">
        {open.map((turno) => (
          <li key={turno.courtSlotId}>
            Revisá <strong>{turno.cancha} de {turno.desde} a {turno.hasta}</strong>
            {turno.reserva ? `, reserva de ${turno.reserva}` : ""}: {turno.diferenciaCents < 0 ? "faltarían" : "sobrarían"}{" "}
            {pesos(Math.abs(turno.diferenciaCents))}.
          </li>
        ))}
        {openCharges.map((charge, index) => (
          <li key={`charge-${index}`}>
            No apareció el cobro de <strong>{charge.etiqueta}</strong> por {pesos(charge.montoCents)}.
          </li>
        ))}
        {crossing.cobrosSinAsignar.map((row, index) => (
          <li key={`loose-${index}`}>
            Entraron <strong>{pesos(row.montoCents)} a las {row.hora}</strong>
            {row.operacion ? ` (operación ${row.operacion})` : ""} sin un turno que coincida.
          </li>
        ))}
      </ul>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Turno</TableHead>
            <TableHead className="text-right">Pagos esperados</TableHead>
            <TableHead>Transferencias</TableHead>
            <TableHead className="text-right">Diferencia</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {crossing.turnos.map((turno) => (
            <TableRow key={turno.courtSlotId} className={cn(turno.diferenciaCents !== 0 && "font-semibold")}>
              <TableCell>
                {turno.cancha} {turno.desde} – {turno.hasta}
                {turno.reserva && <span className="block text-xs font-normal text-muted-foreground">{turno.reserva}</span>}
              </TableCell>
              <TableCell className="text-right">{turno.pagosEsperados}</TableCell>
              <TableCell>{transfersText(turno)}</TableCell>
              <TableCell className="text-right">{pesos(turno.diferenciaCents)}</TableCell>
            </TableRow>
          ))}
          {crossing.otrosCargos.map((charge, index) => (
            <TableRow key={`other-${index}`} className={cn(!charge.transferencia && "font-semibold")}>
              <TableCell>{charge.etiqueta}</TableCell>
              <TableCell className="text-right">1</TableCell>
              <TableCell>{charge.transferencia?.hora ?? "Ninguna"}</TableCell>
              <TableCell className="text-right">{pesos(charge.transferencia ? 0 : -charge.montoCents)}</TableCell>
            </TableRow>
          ))}
          {crossing.cobrosSinAsignar.map((row, index) => (
            <TableRow key={`loose-${index}`} className="font-semibold">
              <TableCell>Sin turno que coincida</TableCell>
              <TableCell className="text-right">0</TableCell>
              <TableCell>{row.hora}</TableCell>
              <TableCell className="text-right">{pesos(row.montoCents)}</TableCell>
            </TableRow>
          ))}
          <TableRow className="font-semibold">
            <TableCell>Total</TableCell>
            <TableCell className="text-right">{expectedCount}</TableCell>
            <TableCell>{pesos(crossing.entroCents)}</TableCell>
            <TableCell className="text-right">{pesos(crossing.diferenciaCents)}</TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </div>
  );
}

export function DiffAnalysis({
  date,
  compensatesBetweenMethods,
}: {
  date: string;
  compensatesBetweenMethods: boolean;
}) {
  const analyze = useMutation({
    mutationFn: async (): Promise<AnalyzeResponse> => {
      const response = await fetch("/api/court-balance/analyze-diff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || "No se pudo analizar la diferencia.");
      return body as AnalyzeResponse;
    },
  });
  const data = analyze.data;

  return (
    <div className="space-y-3 rounded-lg border p-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium">Análisis de la diferencia</p>
          <p className="text-sm text-muted-foreground">
            Cruza cada transferencia con el turno que terminó cerca de esa hora y le pide a Gemini que explique lo que no cierra.
            {compensatesBetweenMethods
              ? " Entre medios el total se compensa, pero cada medio se analiza por separado."
              : ""}
          </p>
        </div>
        <Button type="button" size="sm" onClick={() => analyze.mutate()} disabled={analyze.isPending}>
          {analyze.isPending ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
          ) : (
            <Sparkles className="mr-2 h-4 w-4" aria-hidden />
          )}
          {analyze.isPending ? "Analizando…" : "Analizar diff"}
        </Button>
      </div>

      {analyze.isError && (
        <p className="text-sm text-destructive">
          {analyze.error instanceof Error ? analyze.error.message : "No se pudo analizar la diferencia."}
        </p>
      )}

      {data && (
        <div className="space-y-4">
          {data.crossings.map((crossing) => (
            <CrossingBlock key={crossing.medioPago} crossing={crossing} />
          ))}
          {data.explanation && (
            <div className="space-y-2">
              <h3 className="text-sm font-semibold">Explicación de Gemini</h3>
              <p className="text-sm">{data.explanation.explicacion}</p>
              {data.explanation.proximosPasos.length > 0 && (
                <ol className="list-decimal space-y-1 pl-5 text-sm">
                  {data.explanation.proximosPasos.map((step, index) => (
                    <li key={index}>{step}</li>
                  ))}
                </ol>
              )}
            </div>
          )}
          {data.aiError && (
            <p className="text-sm text-muted-foreground">El cruce está completo, pero falta la explicación: {data.aiError}</p>
          )}
          <p className="text-xs text-muted-foreground">
            El cruce es una estimación por monto y horario. Verificá el turno antes de cambiar un registro.
            {data.explanation ? ` Explicación generada con IA (${data.model}).` : ""}
          </p>
        </div>
      )}
    </div>
  );
}
