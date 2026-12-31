import type {
  ExpectedBySource,
  ExpectedCharge,
  SettlementCrossMethod,
} from "@/lib/finance/settlement-match";
import type { CourtSlotWithCourt } from "@/models/db/court";
import type { CourtReservationSlot } from "@/repositories/court-reservations.repository";
import type { SlotPackSaleRow } from "@/repositories/slot-credits.repository";
import type { CrossingTransfer, MethodCrossing } from "@/lib/finance/diff-crossing";

export type DiffMethod = SettlementCrossMethod & {
  paymentMethodName: string;
  missingTariff: number;
  reconciles: boolean;
  sources: ExpectedBySource;
};

export type DiffManualExpense = {
  paymentMethodName: string;
  category: "expense" | "withdrawal";
  amountCents: number;
  description: string | null;
};

export type DayForDiffAnalysis = {
  date: string;
  timezone: string;
  methods: DiffMethod[];
  charges: ExpectedCharge[];
  slots: CourtSlotWithCourt[];
  packs: SlotPackSaleRow[];
  manualExpenses: DiffManualExpense[];
  reservations?: CourtReservationSlot[];
  dayNotes?: string | null;
};

/** Diferencia por medio (entró menos lo registrado). Los medios que no concilian no entran. */
export function diffSummary(
  methods: Array<{ paymentMethodName: string; expectedCents: number; collectedCents: number; reconciles: boolean }>,
): {
  totalDifferenceCents: number;
  anyDiff: boolean;
  compensatesBetweenMethods: boolean;
  differences: Array<{ paymentMethodName: string; differenceCents: number }>;
} {
  const differences = methods
    .filter((method) => method.reconciles)
    .map((method) => ({
      paymentMethodName: method.paymentMethodName,
      differenceCents: method.collectedCents - method.expectedCents,
    }));
  const totalDifferenceCents = differences.reduce((sum, method) => sum + method.differenceCents, 0);
  const anyDiff = differences.some((method) => method.differenceCents !== 0);
  return {
    totalDifferenceCents,
    anyDiff,
    compensatesBetweenMethods: anyDiff && totalDifferenceCents === 0,
    differences,
  };
}

function truncate(value: string | null | undefined, max: number): string | null {
  const text = (value ?? "").trim();
  if (!text) return null;
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

function personName(person: { first_name: string; last_name: string } | null | undefined): string | null {
  const name = `${person?.first_name ?? ""} ${person?.last_name ?? ""}`.trim();
  return name || null;
}

function pesosText(cents: number): string {
  const amount = (Math.abs(cents) / 100).toLocaleString("es-AR", { maximumFractionDigits: 2 });
  return `${cents < 0 ? "-" : ""}$${amount}`;
}

export function reservationNames(rows: CourtReservationSlot[]): Map<number, string> {
  const names = new Map<number, string>();
  for (const row of rows) {
    const name = row.reservation_status === "reserved" ? row.reserved_player_name?.trim() : null;
    if (name) names.set(row.id, name);
  }
  return names;
}

/** El cruce ya resuelto por el sistema, más el detalle que ayuda a explicarlo. Todo en pesos. */
export function buildDiffPayload(input: DayForDiffAnalysis, crossings: MethodCrossing[]) {
  const names = reservationNames(input.reservations ?? []);
  const withDiff = new Set(crossings.map((crossing) => crossing.medioPago));
  const transfer = (row: CrossingTransfer) => ({
    hora: row.hora,
    monto: pesosText(row.montoCents),
    operacion: row.operacion,
    cruceConfirmadoAMano: row.confirmada,
  });
  return {
    fecha: input.date,
    mediosConDiferencia: crossings.map((crossing) => ({
      medioPago: crossing.medioPago,
      registrado: pesosText(crossing.esperadoCents),
      entroEnLaCuenta: pesosText(crossing.entroCents),
      diferencia: pesosText(crossing.diferenciaCents),
      crucePorTurno: crossing.turnos.map((turno) => ({
        turno: `${turno.cancha} ${turno.desde}–${turno.hasta}`,
        reserva: turno.reserva,
        pagosEsperados: turno.pagosEsperados,
        transferencias: turno.transferencias.map(transfer),
        diferencia: pesosText(turno.diferenciaCents),
      })),
      packsClasesYTorneos: crossing.otrosCargos.map((charge) => ({
        concepto: charge.etiqueta,
        monto: pesosText(charge.montoCents),
        transferencia: charge.transferencia ? transfer(charge.transferencia) : null,
      })),
      cobrosSinAsignar: crossing.cobrosSinAsignar.map(transfer),
    })),
    turnosJugados: input.slots
      .filter((slot) => slot.was_played)
      .map((slot) => ({
        turno: `${slot.court?.name ?? "Sin cancha"} ${slot.start_time.slice(0, 5)}–${slot.end_time.slice(0, 5)}`,
        reserva: names.get(slot.id) ?? null,
        nota: truncate(slot.notes, 240),
        puestos: [
          { player: slot.player1, method: slot.player1_payment_method, note: slot.player1_note },
          { player: slot.player2, method: slot.player2_payment_method, note: slot.player2_note },
          { player: slot.player3, method: slot.player3_payment_method, note: slot.player3_note },
          { player: slot.player4, method: slot.player4_payment_method, note: slot.player4_note },
        ].map((seat) => ({
          jugador: personName(seat.player),
          medioPago: seat.method?.name ?? "SIN MEDIO CARGADO",
          usaCredito: seat.method?.consumes_slot_credit === true,
          nota: truncate(seat.note, 200),
        })),
      })),
    packsVendidos: input.packs.map((pack) => ({
      jugador: `${pack.first_name} ${pack.last_name}`.trim() || "Sin jugador",
      pack: pack.name,
      medioPago: pack.payment_method_name,
      monto: pesosText(Math.round(Number(pack.amount_paid) * 100)),
      nota: truncate(pack.notes, 200),
    })),
    otrosMovimientos: input.methods
      .filter((method) => withDiff.has(method.paymentMethodName))
      .flatMap((method) =>
        method.rows
          .filter((row) => row.effectiveKind !== "collection" || row.amountCents <= 0)
          .map((row) => ({
            medioPago: method.paymentMethodName,
            tipo: row.effectiveKind,
            monto: pesosText(row.amountCents),
            operacion: row.sourceId,
            descripcion: truncate(row.description, 200),
          })),
      ),
    gastosManuales: input.manualExpenses.map((expense) => ({
      medioPago: expense.paymentMethodName,
      monto: pesosText(expense.amountCents),
      descripcion: truncate(expense.description, 200),
    })),
    notasDelDia: truncate(input.dayNotes, 600),
  };
}

export type DiffPayload = ReturnType<typeof buildDiffPayload>;

export interface DiffExplanation {
  explicacion: string;
  proximosPasos: string[];
}

/** Esquema OpenAPI que se le pide a Gemini (responseSchema). */
const DIFF_ANALYSIS_SCHEMA = {
  type: "OBJECT",
  required: ["explicacion", "proximosPasos"],
  properties: {
    explicacion: { type: "STRING" },
    proximosPasos: { type: "ARRAY", items: { type: "STRING" } },
  },
} as const;

export const DIFF_ANALYSIS_INSTRUCTIONS = [
  "Ayudás al encargado de un club de pádel a encontrar por qué lo registrado en un medio de pago no coincide con lo que entró en la cuenta.",
  "El sistema ya cruzó cada transferencia con un turno, por monto y por cercanía al final del partido (los jugadores suelen transferir al terminar). Está en crucePorTurno. No rehagas el cruce ni las cuentas: explicá los turnos cuya diferencia no es $0 y los cobrosSinAsignar.",
  "Usá solo los datos enviados. No inventes turnos, nombres, operaciones ni montos.",
  "Hablá solo de los medios de mediosConDiferencia. Los demás, como el efectivo, no se concilian contra una cuenta: no son un faltante.",
  "Buscá pistas en turnosJugados: notas, jugadores, puestos sin medio cargado o puestos del mismo turno con otro medio. Si falta una transferencia, las causas habituales son que no se pagó, que se pagó en efectivo o a otra cuenta, o que el medio se cargó mal. Si sobra, que falta registrar un pago.",
  "El cruce es una estimación por horario: decí 'probablemente', salvo en cruces confirmados a mano.",
  "Escribí en español rioplatense, breve y con montos en pesos. explicacion: 2 a 4 frases, nombrando el turno y la reserva. proximosPasos: de 1 a 3 acciones concretas.",
].join("\n");

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function textOrNull(value: unknown): string | null {
  if (typeof value !== "string") return null;
  return value.trim() || null;
}

export function parseDiffExplanation(raw: unknown): DiffExplanation | null {
  if (!isRecord(raw)) return null;
  const explicacion = truncate(textOrNull(raw.explicacion), 1500);
  if (!explicacion) return null;
  const proximosPasos = (Array.isArray(raw.proximosPasos) ? raw.proximosPasos : [])
    .map((value) => truncate(textOrNull(value), 300))
    .filter((value): value is string => value != null)
    .slice(0, 3);
  return { explicacion, proximosPasos };
}

export class DiffAnalysisAIError extends Error {
  readonly code: "timeout" | "upstream" | "invalid_response";

  constructor(code: DiffAnalysisAIError["code"], message: string) {
    super(message);
    this.name = "DiffAnalysisAIError";
    this.code = code;
  }
}

function outputText(body: unknown): string | null {
  if (!isRecord(body) || !Array.isArray(body.candidates)) return null;
  const first = body.candidates[0];
  if (!isRecord(first) || !isRecord(first.content) || !Array.isArray(first.content.parts)) return null;
  const texts: string[] = [];
  for (const part of first.content.parts) {
    if (isRecord(part) && part.thought !== true && typeof part.text === "string") texts.push(part.text);
  }
  const joined = texts.join("").trim();
  return joined || null;
}

function finishReason(body: unknown): string | null {
  if (!isRecord(body)) return null;
  const first = Array.isArray(body.candidates) ? body.candidates[0] : null;
  if (isRecord(first) && typeof first.finishReason === "string") return first.finishReason;
  const feedback = body.promptFeedback;
  return isRecord(feedback) && typeof feedback.blockReason === "string" ? feedback.blockReason : null;
}

/** Motivo que puede ver el usuario. */
function upstreamMessage(status: number, detail: string): string {
  if (status === 401 || status === 403 || /api key/i.test(detail)) {
    return `Gemini rechazó la clave (${status}). Revisá GEMINI_API_KEY en el servidor.`;
  }
  if (status === 404) return "Gemini no encontró el modelo (404). Revisá GEMINI_MODEL en el servidor.";
  if (status === 429) return "Se alcanzó el límite de uso de Gemini (429). Probá más tarde o revisá la cuota de la clave.";
  if (status >= 500) return `Gemini no está disponible en este momento (${status}). Probá de nuevo en un rato.`;
  if (detail) return `Gemini rechazó la consulta (${status}): ${truncate(detail, 200)}`;
  return `Gemini rechazó la consulta (${status}). El detalle está en el log del servidor.`;
}

/** Le pide a Google Gemini que explique el cruce. Devuelve el JSON ya parseado, sin validar. */
export async function explainDayDiff(
  payload: DiffPayload,
  options: { apiKey: string; model: string; fetchFn?: typeof fetch; timeoutMs?: number },
): Promise<unknown> {
  const fetchFn = options.fetchFn ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 40_000);
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(options.model)}:generateContent`;
  let response: Response;
  try {
    response = await fetchFn(url, {
      method: "POST",
      headers: {
        "x-goog-api-key": options.apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: DIFF_ANALYSIS_INSTRUCTIONS }],
        },
        contents: [
          {
            role: "user",
            parts: [{ text: `Datos del día:\n${JSON.stringify(payload)}` }],
          },
        ],
        generationConfig: {
          responseMimeType: "application/json",
          responseSchema: DIFF_ANALYSIS_SCHEMA,
          // El razonamiento del modelo también consume este límite.
          maxOutputTokens: 16_000,
        },
      }),
      signal: controller.signal,
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new DiffAnalysisAIError("timeout", "La consulta a Gemini tardó demasiado.");
    }
    throw new DiffAnalysisAIError("upstream", "No se pudo contactar a Gemini.");
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    const failed = (await response.json().catch(() => null)) as unknown;
    const detail = isRecord(failed) && isRecord(failed.error) ? textOrNull(failed.error.message) ?? "" : "";
    console.error("Gemini generateContent:", response.status, options.model, detail);
    throw new DiffAnalysisAIError("upstream", upstreamMessage(response.status, detail));
  }
  const body = (await response.json().catch(() => null)) as unknown;
  const reason = finishReason(body);
  if (reason && reason !== "STOP") {
    console.error("Gemini generateContent incompleto:", options.model, reason);
    throw new DiffAnalysisAIError(
      "invalid_response",
      reason === "MAX_TOKENS"
        ? "El análisis de Gemini quedó cortado por el límite de longitud."
        : `Gemini no completó el análisis (${reason}).`,
    );
  }
  const text = outputText(body);
  if (!text) {
    throw new DiffAnalysisAIError("invalid_response", "Gemini no devolvió un análisis legible.");
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new DiffAnalysisAIError("invalid_response", "Gemini no devolvió un análisis legible.");
  }
}
