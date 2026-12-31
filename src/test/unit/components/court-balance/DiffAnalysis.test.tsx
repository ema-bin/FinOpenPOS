import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { DiffAnalysis } from "@/components/court-balance/DiffAnalysis";

function renderPanel() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <DiffAnalysis date="2026-12-30" compensatesBetweenMethods />
    </QueryClientProvider>,
  );
}

describe("DiffAnalysis", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        date: "2026-12-30",
        model: "gemini-2.5-flash",
        generatedAt: "2026-12-30T23:40:00.000Z",
        summary: {
          totalDifferenceCents: 0,
          compensatesBetweenMethods: true,
          differences: [{ paymentMethodName: "PCP.C1", differenceCents: -1_000_000 }],
        },
        analysis: {
          resumen: "Falta una transferencia del turno de las 19:00 en C1.",
          hallazgos: [
            {
              titulo: "Posible pago sin registrar",
              explicacion: "Hay tres puestos con PCP.C1 y solo dos transferencias.",
              confianza: "alta",
              medioPago: "PCP.C1",
              cancha: "C1",
              turnoDesde: "19:00",
              turnoHasta: "20:30",
              operacion: "op-1",
              montoCents: 1_000_000,
              revisionSugerida: "Revisar el turno de Marina Leffler.",
            },
          ],
          crucesPorTurno: [
            {
              medioPago: "PCP.C1",
              cancha: "C1",
              turnoDesde: "19:00",
              turnoHasta: "20:30",
              pagosEsperados: 3,
              transferencias: ["20:32", "20:32"],
              diferenciaCents: -1_000_000,
              detalle: "Entraron dos de tres.",
            },
          ],
          proximosPasos: ["Revisar el turno de las 19:00 de C1."],
        },
      }),
    }));
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("avisa que entre medios se compensa y analiza el día al hacer clic", async () => {
    renderPanel();
    expect(
      screen.getByText((content, element) =>
        element?.tagName === "P" && Boolean(element.textContent?.includes("Entre medios el total se compensa")),
      ),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Analizar diff/ }));

    await waitFor(() => {
      expect(screen.getByText("Falta una transferencia del turno de las 19:00 en C1.")).toBeInTheDocument();
    });
    expect(screen.getByText("Posible pago sin registrar")).toBeInTheDocument();
    expect(screen.getAllByText(/20:32/).length).toBeGreaterThan(0);
    expect(screen.getByText("Revisar el turno de las 19:00 de C1.")).toBeInTheDocument();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/court-balance/analyze-diff");
    expect(JSON.parse(String(init.body))).toEqual({ date: "2026-12-30" });
  });

  it("muestra el error del servidor si el análisis no se puede hacer", async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      json: async () => ({ error: "Falta configurar GEMINI_API_KEY en el servidor para usar el análisis con IA." }),
    });
    renderPanel();

    fireEvent.click(screen.getByRole("button", { name: /Analizar diff/ }));

    await waitFor(() => {
      expect(screen.getByText(/Falta configurar GEMINI_API_KEY/)).toBeInTheDocument();
    });
  });
});
