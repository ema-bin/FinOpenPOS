import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { DiffAnalysis } from "@/components/court-balance/DiffAnalysis";

const transfer = { operacion: "op-1", hora: "20:32", montoCents: 1_000_000, confirmada: false };
const result = {
  date: "2026-12-30",
  model: "gemini-3.5-flash-lite",
  crossings: [
    {
      medioPago: "PCP.C1",
      esperadoCents: 3_000_000,
      entroCents: 2_000_000,
      diferenciaCents: -1_000_000,
      turnos: [
        {
          courtSlotId: 14,
          cancha: "C1",
          desde: "19:00",
          hasta: "20:30",
          reserva: "Marina Leffler",
          pagosEsperados: 3,
          esperadoCents: 3_000_000,
          transferencias: [transfer, transfer],
          diferenciaCents: -1_000_000,
        },
      ],
      otrosCargos: [],
      cobrosSinAsignar: [],
    },
  ],
  explanation: { explicacion: "Probablemente falta un pago.", proximosPasos: ["Preguntarle a Marina."] },
  aiError: null as string | null,
};

function analyze(ok: boolean, body: unknown) {
  const fetchMock = vi.fn(async () => ({ ok, json: async () => body }));
  vi.stubGlobal("fetch", fetchMock);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <DiffAnalysis date="2026-12-30" compensatesBetweenMethods={false} />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: /Analizar diff/ }));
  return fetchMock;
}

describe("DiffAnalysis", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("muestra el turno a revisar, la tabla y la explicación", async () => {
    const fetchMock = analyze(true, result);
    expect(await screen.findByText("C1 de 19:00 a 20:30")).toBeInTheDocument();
    expect(screen.getByText("20:32, 20:32")).toBeInTheDocument();
    expect(screen.getByText("Probablemente falta un pago.")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/court-balance/analyze-diff",
      expect.objectContaining({ body: JSON.stringify({ date: "2026-12-30" }) }),
    );
  });

  it("si Gemini falla, el cruce se muestra igual", async () => {
    analyze(true, { ...result, explanation: null, aiError: "Se alcanzó el límite de uso de Gemini (429)." });
    expect(await screen.findByText("C1 de 19:00 a 20:30")).toBeInTheDocument();
    expect(screen.getByText(/límite de uso de Gemini/)).toBeInTheDocument();
  });

  it("muestra el error del servidor", async () => {
    analyze(false, { error: "La fecha no es válida." });
    expect(await screen.findByText("La fecha no es válida.")).toBeInTheDocument();
  });
});
