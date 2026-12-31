"use client";

import { useMutation } from "@tanstack/react-query";
import { Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { DiffAnalysisResult, DiffConfidence } from "@/lib/finance/diff-analysis";
import { cn } from "@/lib/utils";

type AnalyzeResponse = {
  date: string;
  model: string;
  generatedAt: string;
  summary: {
    totalDifferenceCents: number;
    compensatesBetweenMethods: boolean;
    differences: Array<{ paymentMethodName: string; differenceCents: number }>;
  };
  analysis: DiffAnalysisResult;
};

function pesos(cents: number) {
  return (cents / 100).toLocaleString("es-AR", { style: "currency", currency: "ARS" });
}

const CONFIDENCE_STYLE: Record<DiffConfidence, string> = {
  alta: "border-emerald-400 bg-emerald-50 text-emerald-900 dark:border-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-100",
  media: "border-amber-400 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-100",
  baja: "border-border bg-muted text-muted-foreground",
};

const CONFIDENCE_LABEL: Record<DiffConfidence, string> = {
  alta: "Probable",
  media: "Posible",
  baja: "A revisar",
};

function whenOf(iso: string) {
  return new Intl.DateTimeFormat("es-AR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(iso));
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
  const analysis = data?.analysis;

  return (
    <div className="space-y-3 rounded-lg border p-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium">Análisis de la diferencia</p>
          <p className="text-sm text-muted-foreground">
            Le manda a ChatGPT los turnos jugados, los packs y los movimientos del día, y busca
            dónde está la diferencia.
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

      {analyze.isPending && (
        <p className="text-xs text-muted-foreground">
          Consultando a ChatGPT con los datos del día. Puede tardar hasta un minuto.
        </p>
      )}
      {analyze.isError && (
        <p className="text-sm text-destructive">
          {analyze.error instanceof Error ? analyze.error.message : "No se pudo analizar la diferencia."}
        </p>
      )}

      {analysis && (
        <div className="space-y-4">
          <p className="text-sm">{analysis.resumen}</p>

          {analysis.hallazgos.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-sm font-semibold">Qué revisar primero</h3>
              <ul className="space-y-2">
                {analysis.hallazgos.map((finding, index) => (
                  <li key={`${finding.titulo}-${index}`} className="rounded-md border p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium">{finding.titulo}</p>
                      <span
                        className={cn(
                          "rounded-full border px-2 py-0.5 text-xs font-medium",
                          CONFIDENCE_STYLE[finding.confianza],
                        )}
                      >
                        {CONFIDENCE_LABEL[finding.confianza]}
                      </span>
                    </div>
                    <p className="pt-1 text-sm">{finding.explicacion}</p>
                    <p className="flex flex-wrap gap-x-3 gap-y-0.5 pt-1 text-xs text-muted-foreground">
                      {finding.medioPago && <span>{finding.medioPago}</span>}
                      {finding.cancha && <span>{finding.cancha} {finding.turnoDesde} – {finding.turnoHasta}</span>}
                      {finding.operacion && <span>Operación {finding.operacion}</span>}
                      {finding.montoCents != null && <span>{pesos(finding.montoCents)}</span>}
                    </p>
                    <p className="pt-1 text-sm">
                      <span className="font-medium">Revisar: </span>
                      {finding.revisionSugerida}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {analysis.crucesPorTurno.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-sm font-semibold">Cruce por turno</h3>
              <div className="space-y-2 md:hidden">
                {analysis.crucesPorTurno.map((row, index) => (
                  <div key={index} className="rounded-md border p-3">
                    <p className="font-medium">
                      {row.cancha} · {row.turnoDesde} – {row.turnoHasta}
                    </p>
                    <p className="text-xs text-muted-foreground">{row.medioPago}</p>
                    <p className="text-sm">
                      Pagos esperados {row.pagosEsperados} · Transferencias{" "}
                      {row.transferencias.length > 0 ? row.transferencias.join(" y ") : "sin atribuir"}
                    </p>
                    <p className="text-sm font-medium">{pesos(row.diferenciaCents)}</p>
                    {row.detalle && <p className="text-xs text-muted-foreground">{row.detalle}</p>}
                  </div>
                ))}
              </div>
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Turno</TableHead>
                      <TableHead>Medio</TableHead>
                      <TableHead className="text-right">Pagos esperados</TableHead>
                      <TableHead>Transferencias</TableHead>
                      <TableHead className="text-right">Diferencia</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {analysis.crucesPorTurno.map((row, index) => (
                      <TableRow key={index}>
                        <TableCell>
                          {row.cancha} {row.turnoDesde} – {row.turnoHasta}
                        </TableCell>
                        <TableCell>{row.medioPago}</TableCell>
                        <TableCell className="text-right">{row.pagosEsperados}</TableCell>
                        <TableCell>
                          {row.transferencias.length > 0 ? row.transferencias.join(" y ") : "Sin atribuir"}
                        </TableCell>
                        <TableCell className="text-right">{pesos(row.diferenciaCents)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}

          {analysis.proximosPasos.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-sm font-semibold">Próximos pasos</h3>
              <ol className="list-decimal space-y-1 pl-5 text-sm">
                {analysis.proximosPasos.map((step, index) => (
                  <li key={index}>{step}</li>
                ))}
              </ol>
            </div>
          )}

          <p className="text-xs text-muted-foreground">
            Análisis generado con IA ({data?.model}) el {whenOf(data?.generatedAt ?? "")} con los
            datos del día. Verificá cada turno o movimiento en la pantalla antes de ajustar un registro.
          </p>
        </div>
      )}
    </div>
  );
}
