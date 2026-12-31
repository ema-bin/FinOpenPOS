import { describe, expect, it, vi } from "vitest";
import {
  buildDiffPayload,
  DiffAnalysisAIError,
  diffSummary,
  explainDayDiff,
  parseDiffExplanation,
  reservationNames,
  type DayForDiffAnalysis,
} from "@/lib/finance/diff-analysis";
import { crossByTime } from "@/lib/finance/diff-crossing";
import {
  crossSettlements,
  expectedBySource,
  type ExpectedCharge,
  type SettlementMarkInput,
  type SettlementMovement,
} from "@/lib/finance/settlement-match";
import type { CourtSlotWithCourt } from "@/models/db/court";
import type { CourtReservationSlot } from "@/repositories/court-reservations.repository";

const C1 = 2;
const CASH = 3;
const C2 = 4;
const SEAT = 1_000_000;

type SlotSpec = [id: number, start: string, end: string, seats: number];
type TransferSpec = [time: string, cents?: number];

function slotRow(id: number, court: string, start: string, end: string): CourtSlotWithCourt {
  return {
    id,
    court_id: 1,
    slot_date: "2026-12-30",
    start_time: `${start}:00`,
    end_time: `${end}:00`,
    was_played: true,
    notes: null,
    court: { id: 1, name: court },
  } as CourtSlotWithCourt;
}

function seatCharges(paymentMethodId: number, specs: SlotSpec[]): ExpectedCharge[] {
  return specs.flatMap(([id, start, end, seats]) =>
    Array.from({ length: seats }, (_, index) => ({
      key: `seat:${id}:${index + 1}`,
      kind: "court_seat" as const,
      paymentMethodId,
      amountCents: SEAT,
      courtSlotId: id,
      seatIndex: index + 1,
      packId: null,
      orderId: null,
      label: `${start}–${end}`,
    })),
  );
}

function transfers(paymentMethodId: number, specs: TransferSpec[]): SettlementMovement[] {
  return specs.map(([time, cents = SEAT], index) => ({
    id: paymentMethodId * 100 + index,
    paymentMethodId,
    sourceId: `op-${paymentMethodId}-${index}`,
    transactionType: "SETTLEMENT",
    paymentMethodType: "account_money",
    businessUnit: "mercadopago",
    subUnit: "qr",
    amountCents: cents,
    at: new Date(time.includes("T") ? `${time}:00-03:00` : `2026-12-30T${time}:00-03:00`).toISOString(),
  }));
}

function day(input: {
  slots: CourtSlotWithCourt[];
  charges: ExpectedCharge[];
  rows: SettlementMovement[];
  marks?: SettlementMarkInput[];
}): DayForDiffAnalysis {
  const names = new Map([[C1, "PCP.C1"], [CASH, "EFECTIVO"], [C2, "PCP.C2"]]);
  return {
    date: "2026-12-30",
    timezone: "America/Argentina/Buenos_Aires",
    methods: crossSettlements({
      paymentMethodIds: [C1, CASH, C2],
      charges: input.charges,
      rows: input.rows,
      marks: input.marks ?? [],
    }).map((method) => ({
      ...method,
      paymentMethodName: names.get(method.paymentMethodId) ?? "",
      missingTariff: 0,
      reconciles: method.paymentMethodId !== CASH,
      sources: expectedBySource([]),
    })),
    charges: input.charges,
    slots: input.slots,
    packs: [],
    manualExpenses: [],
    reservations: [
      { id: 14, reservation_status: "reserved", reserved_player_name: "Marina Leffler" } as CourtReservationSlot,
    ],
    dayNotes: null,
  };
}

const C1_SLOTS: SlotSpec[] = [
  [11, "14:30", "16:00", 1],
  [12, "16:00", "17:30", 2],
  [13, "17:30", "19:00", 2],
  [14, "19:00", "20:30", 3],
  [15, "20:30", "22:00", 2],
  [16, "22:00", "23:30", 1],
];
const C1_TIMES: TransferSpec[] = [
  ["16:05"], ["17:34"], ["17:35"], ["19:04"], ["19:05"], ["20:32"], ["20:32"], ["22:27"], ["22:30"], ["23:58"],
];
const C2_SLOTS: SlotSpec[] = [
  [21, "14:30", "16:00", 2],
  [22, "16:00", "17:30", 2],
  [23, "17:30", "19:00", 3],
  [24, "19:00", "20:30", 2],
  [25, "20:30", "22:00", 2],
  [26, "22:00", "23:30", 3],
];
const C2_TIMES: TransferSpec[] = [
  ["15:54", 2 * SEAT], ["16:20", 2 * SEAT], ["19:01"], ["19:02"], ["19:02"], ["20:33"], ["20:37"],
  ["21:55"], ["22:01"], ["23:36"], ["23:36"], ["23:37"],
];

function realDay(extraC2: TransferSpec[] = []): DayForDiffAnalysis {
  const cash = { ...seatCharges(CASH, [[14, "19:00", "20:30", 1]])[0], key: "seat:14:4", seatIndex: 4 };
  return day({
    slots: [
      ...C1_SLOTS.map(([id, start, end]) => slotRow(id, "C1", start, end)),
      ...C2_SLOTS.map(([id, start, end]) => slotRow(id, "C2", start, end)),
    ],
    charges: [...seatCharges(C1, C1_SLOTS), ...seatCharges(C2, C2_SLOTS), cash],
    rows: [...transfers(C1, C1_TIMES), ...transfers(C2, [...C2_TIMES, ...extraC2])],
  });
}

function cross(input: DayForDiffAnalysis) {
  return crossByTime({ ...input, reservationNames: reservationNames(input.reservations ?? []) });
}

describe("crossByTime", () => {
  it("30/12: encuentra el pago que falta en C1 de 19:00 a 20:30 y deja afuera efectivo y C2", () => {
    const crossings = cross(realDay());
    expect(crossings.map((item) => item.medioPago)).toEqual(["PCP.C1"]);
    const [c1] = crossings;
    expect(c1.diferenciaCents).toBe(-SEAT);
    expect(c1.cobrosSinAsignar).toEqual([]);
    expect(c1.turnos.map((turno) => [turno.desde, turno.transferencias.map((row) => row.hora), turno.diferenciaCents])).toEqual([
      ["14:30", ["16:05"], 0],
      ["16:00", ["17:34", "17:35"], 0],
      ["17:30", ["19:04", "19:05"], 0],
      ["19:00", ["20:32", "20:32"], -SEAT],
      ["20:30", ["22:27", "22:30"], 0],
      ["22:00", ["23:58"], 0],
    ]);
    expect(c1.turnos[3].reserva).toBe("Marina Leffler");
  });

  it("un cobro doble cubre dos puestos y el que sobra queda sin asignar", () => {
    const c2 = cross(realDay([["23:50", 700_000]])).find((item) => item.medioPago === "PCP.C2");
    expect(c2?.turnos.every((turno) => turno.diferenciaCents === 0)).toBe(true);
    expect(c2?.turnos[0].transferencias.map((row) => row.hora)).toEqual(["15:54"]);
    expect(c2?.turnos[1].transferencias.map((row) => row.hora)).toEqual(["16:20"]);
    expect(c2?.cobrosSinAsignar.map((row) => row.montoCents)).toEqual([700_000]);
  });

  it("cruza un turno que pasa la medianoche", () => {
    const specs: SlotSpec[] = [[31, "23:30", "01:00", 2]];
    const [c1] = cross(day({
      slots: [slotRow(31, "C1", "23:30", "01:00")],
      charges: seatCharges(C1, specs),
      rows: transfers(C1, [["2026-12-31T01:04"]]),
    }));
    expect(c1.turnos[0].transferencias.map((row) => row.hora)).toEqual(["01:04"]);
    expect(c1.turnos[0].diferenciaCents).toBe(-SEAT);
  });

  it("respeta un cruce marcado a mano aunque el horario sugiera otro", () => {
    const specs: SlotSpec[] = [[11, "14:30", "16:00", 1], [14, "19:00", "20:30", 1]];
    const [c1] = cross(day({
      slots: specs.map(([id, start, end]) => slotRow(id, "C1", start, end)),
      charges: seatCharges(C1, specs),
      rows: transfers(C1, [["16:05"]]),
      marks: [{ rowId: C1 * 100, kind: "court_seat", courtSlotId: 14, seatIndex: 1, packId: null, orderId: null }],
    }));
    expect(c1.turnos.map((turno) => turno.diferenciaCents)).toEqual([-SEAT, 0]);
    expect(c1.turnos[1].transferencias[0].confirmada).toBe(true);
  });

  it("cruza un pack por monto cuando el cobro no corresponde a un turno", () => {
    const pack: ExpectedCharge = {
      key: "pack:9", kind: "pack", paymentMethodId: C1, amountCents: 4_000_000,
      courtSlotId: null, seatIndex: null, packId: 9, orderId: null, label: "Ana · Pack 4",
    };
    const [c1] = cross(day({
      slots: [slotRow(11, "C1", "14:30", "16:00")],
      charges: [...seatCharges(C1, [[11, "14:30", "16:00", 1]]), pack],
      rows: transfers(C1, [["12:00", 4_000_000]]),
    }));
    expect(c1.otrosCargos[0].transferencia?.hora).toBe("12:00");
    expect(c1.turnos[0].diferenciaCents).toBe(-SEAT);
  });
});

describe("diffSummary", () => {
  it("detecta que entre medios se compensa y no cuenta los que no concilian", () => {
    const summary = diffSummary([
      { paymentMethodName: "PCP.C1", expectedCents: 3_000_000, collectedCents: 2_000_000, reconciles: true },
      { paymentMethodName: "PCP.C2", expectedCents: 1_000_000, collectedCents: 2_000_000, reconciles: true },
      { paymentMethodName: "EFECTIVO", expectedCents: 1_000_000, collectedCents: 0, reconciles: false },
    ]);
    expect(summary).toMatchObject({ anyDiff: true, totalDifferenceCents: 0, compensatesBetweenMethods: true });
    expect(summary.differences).toHaveLength(2);
  });
});

describe("explicación de Gemini", () => {
  const payload = () => {
    const input = realDay();
    return buildDiffPayload(input, cross(input));
  };
  const reply = (body: unknown, status = 200) =>
    vi.fn(async () => ({ ok: status < 400, status, json: async () => body })) as unknown as typeof fetch;

  it("recibe el cruce resuelto, en pesos y solo de los medios con diferencia", () => {
    const data = payload();
    expect(data.mediosConDiferencia).toHaveLength(1);
    expect(data.mediosConDiferencia[0].diferencia).toBe("-$10.000");
    expect(data.mediosConDiferencia[0].crucePorTurno[3]).toMatchObject({ reserva: "Marina Leffler", diferencia: "-$10.000" });
  });

  it("arma la consulta y devuelve el JSON", async () => {
    const fetchFn = reply({ candidates: [{ content: { parts: [{ text: '{"explicacion":"ok"}' }] } }] });
    await expect(explainDayDiff(payload(), { apiKey: "k", model: "m", fetchFn })).resolves.toEqual({ explicacion: "ok" });
    const [url, init] = (fetchFn as unknown as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe("https://generativelanguage.googleapis.com/v1beta/models/m:generateContent");
    expect(init.headers["x-goog-api-key"]).toBe("k");
    expect(JSON.parse(String(init.body)).generationConfig.responseSchema).toBeDefined();
  });

  it("limpia la respuesta y rechaza una sin explicación", () => {
    expect(parseDiffExplanation({ explicacion: " Falta un pago. ", proximosPasos: [" Revisar. ", "", 42] })).toEqual({
      explicacion: "Falta un pago.",
      proximosPasos: ["Revisar."],
    });
    expect(parseDiffExplanation({ proximosPasos: [] })).toBeNull();
  });

  it.each([
    [400, "API key not valid", /GEMINI_API_KEY/],
    [400, "Invalid schema", /Invalid schema/],
    [404, "", /GEMINI_MODEL/],
    [429, "", /límite de uso/],
    [503, "", /no está disponible/],
  ])("explica el error %i de Gemini (%s)", async (status, message, expected) => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await expect(
      explainDayDiff(payload(), { apiKey: "k", model: "m", fetchFn: reply({ error: { message } }, status) }),
    ).rejects.toThrow(expected);
    log.mockRestore();
  });

  it("avisa si la respuesta quedó cortada", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const fetchFn = reply({ candidates: [{ finishReason: "MAX_TOKENS", content: { parts: [{ text: "{" }] } }] });
    await expect(explainDayDiff(payload(), { apiKey: "k", model: "m", fetchFn })).rejects.toThrow(/quedó cortado/);
    log.mockRestore();
  });

  it("corta si Gemini no responde", async () => {
    const fetchFn = vi.fn((_url: unknown, init: { signal: AbortSignal }) => new Promise((_resolve, reject) => {
      init.signal.addEventListener("abort", () => reject(Object.assign(new Error("aborted"), { name: "AbortError" })));
    })) as unknown as typeof fetch;
    await expect(
      explainDayDiff(payload(), { apiKey: "k", model: "m", fetchFn, timeoutMs: 10 }),
    ).rejects.toBeInstanceOf(DiffAnalysisAIError);
  });
});
