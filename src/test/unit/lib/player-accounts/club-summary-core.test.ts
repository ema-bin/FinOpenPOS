import { describe, expect, it, vi } from "vitest";
import {
  debtFromItems,
  openOrderBalance,
  sortTournaments,
  summaryBlock,
  type SummaryTournament,
} from "@/lib/player-accounts/club-summary-core";

describe("summaryBlock", () => {
  it("no consulta un módulo apagado", async () => {
    const load = vi.fn();
    expect(await summaryBlock(false, load)).toEqual({ state: "off" });
    expect(load).not.toHaveBeenCalled();
  });

  it("un error queda aislado en su bloque", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(await summaryBlock(true, async () => Promise.reject(new Error("x")))).toEqual({ state: "error" });
    log.mockRestore();
  });
});

describe("openOrderBalance", () => {
  it("resta descuento y pagos parciales", () => {
    expect(
      openOrderBalance({
        total_amount: "3000",
        discount_percentage: "10",
        discount_amount: 0,
        items: [
          { quantity: 2, unit_price: "1000" },
          { quantity: 1, unit_price: 1000 },
        ],
        payments: [{ amount: "700" }],
      })
    ).toBe(2000);
  });

  it("nunca da negativo", () => {
    expect(
      openOrderBalance({
        total_amount: 100,
        discount_percentage: null,
        discount_amount: null,
        items: [],
        payments: [{ amount: 500 }],
      })
    ).toBe(0);
  });
});

describe("debtFromItems", () => {
  it("saca los ítems en cero y suma el resto", () => {
    const debt = debtFromItems([
      { kind: "buffet", label: "Cuenta de cantina", amount: 0 },
      { kind: "classes", label: "Clases 12/2026", amount: 1000.1 },
      { kind: "tournament", label: "Inscripción", amount: 0.2 },
    ]);
    expect(debt.total).toBe(1000.3);
    expect(debt.items).toHaveLength(2);
  });
});

describe("sortTournaments", () => {
  it("pone primero los pendientes y después los terminados más nuevos", () => {
    const row = (id: number, finished: boolean, startDate: string | null): SummaryTournament => ({
      id,
      name: `T${id}`,
      startDate,
      status: finished ? "finished" : "draft",
      finished,
      isSubstitute: false,
      roundReached: null,
      points: null,
    });
    const sorted = sortTournaments([
      row(1, true, "2026-01-01"),
      row(2, false, null),
      row(3, true, "2026-05-01"),
      row(4, false, "2027-01-10"),
    ]);
    expect(sorted.map((item) => item.id)).toEqual([4, 2, 3, 1]);
  });
});
