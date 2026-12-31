import { describe, expect, it, vi } from "vitest";
import {
  analyzeDayDiff,
  buildDiffDayPayload,
  buildDiffAnalysisInput,
  diffSummary,
  DiffAnalysisAIError,
  validateDiffAnalysis,
  type DayForDiffAnalysis,
  type DiffMethod,
} from "@/lib/finance/diff-analysis";
import {
  crossSettlements,
  expectedBySource,
  type ExpectedCharge,
  type SettlementMovement,
} from "@/lib/finance/settlement-match";
import type { CourtSlotWithCourt } from "@/models/db/court";
import type { CourtReservationSlot } from "@/repositories/court-reservations.repository";

const MP_ID = 2;
const CASH_ID = 3;

function slot(patch: Partial<CourtSlotWithCourt> & Pick<CourtSlotWithCourt, "id">): CourtSlotWithCourt {
  return {
    user_uid: "user-1",
    court_id: 1,
    slot_date: "2026-12-30",
    start_time: "19:00",
    end_time: "20:30",
    was_played: true,
    notes: null,
    player1_payment_method_id: MP_ID,
    player1_note: null,
    player2_payment_method_id: MP_ID,
    player2_note: null,
    player3_payment_method_id: MP_ID,
    player3_note: null,
    player4_payment_method_id: CASH_ID,
    player4_note: null,
    player1_id: null,
    player2_id: null,
    player3_id: null,
    player4_id: null,
    created_at: "2026-12-30T00:00:00.000Z",
    court: { id: 1, name: "C1" },
    player1_payment_method: { id: MP_ID, name: "PCP.C1" },
    player2_payment_method: { id: MP_ID, name: "PCP.C1" },
    player3_payment_method: { id: MP_ID, name: "PCP.C1" },
    player4_payment_method: { id: CASH_ID, name: "Efectivo" },
    player1: null,
    player2: null,
    player3: null,
    player4: null,
    ...patch,
  };
}

function charge(seatIndex: number, paymentMethodId: number): ExpectedCharge {
  return {
    key: `seat:10:${seatIndex}`,
    kind: "court_seat",
    paymentMethodId,
    amountCents: 1_000_000,
    courtSlotId: 10,
    seatIndex,
    packId: null,
    orderId: null,
    label: "C1 19:00–20:30",
  };
}

function movement(id: number, sourceId: string): SettlementMovement {
  return {
    id,
    paymentMethodId: MP_ID,
    sourceId,
    transactionType: "SETTLEMENT",
    paymentMethodType: "account_money",
    businessUnit: "mercadopago",
    subUnit: "qr",
    amountCents: 1_000_000,
    at: "2026-12-30T23:32:00.000Z",
  };
}

function dayFixture(): DayForDiffAnalysis {
  const charges = [charge(1, MP_ID), charge(2, MP_ID), charge(3, MP_ID), charge(4, CASH_ID)];
  const crossed = crossSettlements({
    paymentMethodIds: [MP_ID, CASH_ID],
    charges,
    rows: [movement(1, "op-1"), movement(2, "op-2")],
    marks: [],
  });
  const names = new Map([[MP_ID, "PCP.C1"], [CASH_ID, "Efectivo"]]);
  const methods: DiffMethod[] = crossed.map((method) => ({
    ...method,
    paymentMethodName: names.get(method.paymentMethodId) ?? "Medio",
    missingTariff: 0,
    reconciles: method.paymentMethodId === MP_ID,
    sources: expectedBySource(charges.filter((item) => item.paymentMethodId === method.paymentMethodId)),
  }));
  const reservation: CourtReservationSlot = {
    id: 10,
    court_id: 1,
    court_name: "C1",
    slot_date: "2026-12-30",
    start_time: "19:00",
    end_time: "20:30",
    was_played: true,
    reservation_status: "reserved",
    reservation_source: "manual",
    fixed_booking_id: null,
    reserved_player_id: 7,
    reserved_player_name: "Marina Leffler",
    reservation_channel: "admin",
    reserved_at: null,
  };
  return {
    date: "2026-12-30",
    timezone: "America/Argentina/Buenos_Aires",
    methods,
    charges,
    slots: [
      slot({ id: 10 }),
      slot({
        id: 11,
        court_id: 2,
        start_time: "20:30",
        end_time: "22:00",
        court: { id: 2, name: "C2" },
        player1_payment_method_id: null,
        player2_payment_method_id: null,
        player3_payment_method_id: null,
        player4_payment_method_id: null,
        player1_payment_method: null,
        player2_payment_method: null,
        player3_payment_method: null,
        player4_payment_method: null,
      }),
    ],
    packs: [],
    manualExpenses: [],
    reservations: [reservation],
    dayNotes: null,
  };
}

describe("diffSummary", () => {
  it("detecta que entre medios se compensa aunque cada medio tenga su diferencia", () => {
    const summary = diffSummary([
      { paymentMethodName: "PCP.C1", expectedCents: 3_000_000, collectedCents: 2_000_000, reconciles: true },
      { paymentMethodName: "PCP.C2", expectedCents: 1_000_000, collectedCents: 2_000_000, reconciles: true },
      { paymentMethodName: "Efectivo", expectedCents: 1_000_000, collectedCents: 0, reconciles: false },
    ]);
    expect(summary.anyDiff).toBe(true);
    expect(summary.totalDifferenceCents).toBe(0);
    expect(summary.compensatesBetweenMethods).toBe(true);
    expect(summary.differences).toHaveLength(2);
  });

  it("sin diferencias en los medios que concilian no hay nada para analizar", () => {
    const summary = diffSummary([
      { paymentMethodName: "PCP.C1", expectedCents: 1_000_000, collectedCents: 1_000_000, reconciles: true },
    ]);
    expect(summary.anyDiff).toBe(false);
    expect(summary.compensatesBetweenMethods).toBe(false);
  });
});

describe("buildDiffDayPayload", () => {
  it("arma los turnos con reserva, puestos, montos esperados y horarios locales", () => {
    const payload = buildDiffDayPayload(dayFixture());
    expect(payload.resumenPorMedio.find((method) => method.medioPago === "PCP.C1")?.diferenciaCents).toBe(-1_000_000);
    expect(payload.totalGeneral.seCompensaEntreMedios).toBe(false);

    const turno = payload.turnosJugados.find((item) => item.cancha === "C1");
    expect(turno?.reserva).toBe("Marina Leffler");
    expect(turno?.puestos[0].montoEsperadoCents).toBe(1_000_000);
    expect(turno?.puestos[3].medioPago).toBe("Efectivo");
    expect(payload.movimientos.map((row) => row.horaLocal)).toEqual(["20:32", "20:32"]);
    expect(payload.sinMedioDePago).toEqual([{ cancha: "C2", horario: "20:30–22:00", puestos: 4 }]);
  });

  it("el input para el modelo lleva los datos y la instrucción de no compensar", () => {
    const input = buildDiffAnalysisInput(buildDiffDayPayload(dayFixture()));
    expect(input).toContain("Marina Leffler");
    expect(input).toContain("2026-12-30");
  });
});

describe("validateDiffAnalysis", () => {
  it("descarta hallazgos y cruces que citan datos inexistentes, y recalcula la diferencia del cruce", () => {
    const payload = buildDiffDayPayload(dayFixture());
    const result = validateDiffAnalysis(
      {
        resumen: "Falta una transferencia del turno de las 19:00 en C1.",
        hallazgos: [
          {
            titulo: "Falta un pago de C1 19:00",
            explicacion: "Hay tres puestos con PCP.C1 y solo dos transferencias de $10.000 a las 20:32.",
            confianza: "alta",
            medioPago: "PCP.C1",
            cancha: "C1",
            turnoDesde: "19:00",
            turnoHasta: "20:30",
            operacion: "op-1",
            montoCents: 1_000_000,
            revisionSugerida: "Revisar el turno de Marina Leffler en Turnos.",
          },
          {
            titulo: "Turno inventado",
            explicacion: "No existe.",
            confianza: "alta",
            medioPago: "PCP.C1",
            cancha: "C9",
            turnoDesde: "19:00",
            turnoHasta: "20:30",
            operacion: null,
            montoCents: null,
            revisionSugerida: "Nada.",
          },
          {
            titulo: "Operación inventada",
            explicacion: "No existe.",
            confianza: "media",
            medioPago: null,
            cancha: null,
            turnoDesde: null,
            turnoHasta: null,
            operacion: "op-999",
            montoCents: null,
            revisionSugerida: "Nada.",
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
            diferenciaCents: 999,
            detalle: "Entraron dos de tres.",
          },
          {
            medioPago: "PCP.C1",
            cancha: "C1",
            turnoDesde: "19:00",
            turnoHasta: "20:30",
            pagosEsperados: 2,
            transferencias: ["21:00"],
            diferenciaCents: 0,
            detalle: "Horario inexistente y cantidad equivocada.",
          },
        ],
        proximosPasos: [" Revisar el turno de Marina. ", "", 42],
      },
      payload,
    );

    expect(result?.hallazgos).toHaveLength(1);
    expect(result?.hallazgos[0].titulo).toBe("Falta un pago de C1 19:00");
    expect(result?.crucesPorTurno).toHaveLength(1);
    expect(result?.crucesPorTurno[0].diferenciaCents).toBe(-1_000_000);
    expect(result?.proximosPasos).toEqual(["Revisar el turno de Marina."]);
  });

  it("sin resumen válido no hay análisis utilizable", () => {
    const payload = buildDiffDayPayload(dayFixture());
    expect(validateDiffAnalysis({ hallazgos: [] }, payload)).toBeNull();
    expect(validateDiffAnalysis("texto", payload)).toBeNull();
  });
});

describe("analyzeDayDiff", () => {
  it("llama a la API de Gemini con schema estricto y devuelve el JSON parseado", async () => {
    const payload = buildDiffDayPayload(dayFixture());
    const fetchFn = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: JSON.stringify({ resumen: "ok" }) }] } }],
      }),
    })) as unknown as typeof fetch;

    const result = await analyzeDayDiff(payload, { apiKey: "AIza-test", model: "gemini-2.5-flash", fetchFn });
    expect(result).toEqual({ resumen: "ok" });

    const [url, init] = (fetchFn as unknown as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent");
    expect(init.headers["x-goog-api-key"]).toBe("AIza-test");
    const body = JSON.parse(String(init.body));
    expect(body.generationConfig.responseMimeType).toBe("application/json");
    expect(body.generationConfig.responseJsonSchema).toBeDefined();
    expect(body.systemInstruction.parts[0].text).toContain("nunca compensés");
  });

  it.each([
    [400, "API key not valid", /GEMINI_API_KEY/],
    [400, "Invalid schema", /rechazó la consulta \(400\)/],
    [404, "", /GEMINI_MODEL/],
    [429, "", /límite de uso/],
    [503, "", /no está disponible/],
  ])("explica el error %i de Gemini (%s)", async (status, message, expected) => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const fetchFn = vi.fn(async () => ({
      ok: false,
      status,
      json: async () => ({ error: { message } }),
    })) as unknown as typeof fetch;
    await expect(
      analyzeDayDiff(buildDiffDayPayload(dayFixture()), { apiKey: "k", model: "m", fetchFn }),
    ).rejects.toThrow(expected);
    log.mockRestore();
  });

  it("avisa si la respuesta quedó cortada", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const fetchFn = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ candidates: [{ finishReason: "MAX_TOKENS", content: { parts: [{ text: "{" }] } }] }),
    })) as unknown as typeof fetch;
    await expect(
      analyzeDayDiff(buildDiffDayPayload(dayFixture()), { apiKey: "k", model: "m", fetchFn }),
    ).rejects.toThrow(/quedó cortado/);
    log.mockRestore();
  });

  it("mapea un error de Gemini y un timeout a códigos propios", async () => {
    const payload = buildDiffDayPayload(dayFixture());
    const upstream = vi.fn(async () => ({ ok: false, status: 500, json: async () => ({}) })) as unknown as typeof fetch;
    await expect(analyzeDayDiff(payload, { apiKey: "k", model: "m", fetchFn: upstream })).rejects.toMatchObject({
      code: "upstream",
    });

    const hanging = vi.fn((_url: unknown, init: { signal: AbortSignal }) => new Promise((_resolve, reject) => {
      init.signal.addEventListener("abort", () => {
        const error = new Error("aborted");
        error.name = "AbortError";
        reject(error);
      });
    })) as unknown as typeof fetch;
    await expect(
      analyzeDayDiff(payload, { apiKey: "k", model: "m", fetchFn: hanging, timeoutMs: 10 }),
    ).rejects.toBeInstanceOf(DiffAnalysisAIError);
  });
});
