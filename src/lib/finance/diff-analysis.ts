import type {
  ExpectedBySource,
  ExpectedCharge,
  SettlementCrossMethod,
} from "@/lib/finance/settlement-match";
import type { CourtSlotWithCourt } from "@/models/db/court";
import type { CourtReservationSlot } from "@/repositories/court-reservations.repository";
import type { SlotPackSaleRow } from "@/repositories/slot-credits.repository";
import type { TournamentPrize } from "@/lib/finance/class-tournament-charges";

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
  prizes?: TournamentPrize[];
  manualExpenses: DiffManualExpense[];
  reservations?: CourtReservationSlot[];
  dayNotes?: string | null;
  pendingScript?: string | null;
};

export type DiffPayloadSeat = {
  puesto: number;
  jugador: string | null;
  medioPago: string | null;
  usaCredito: boolean;
  montoEsperadoCents: number | null;
  nota: string | null;
};

export type DiffPayloadTurno = {
  cancha: string;
  desde: string;
  hasta: string;
  reserva: string | null;
  tipoReserva: string | null;
  nota: string | null;
  puestos: DiffPayloadSeat[];
};

export type DiffDayPayload = {
  fecha: string;
  zonaHoraria: string;
  resumenPorMedio: Array<{
    medioPago: string;
    concilia: boolean;
    registradoCents: number;
    entroEnLaCuentaCents: number;
    diferenciaCents: number;
    rendimientoCents: number;
    retirosCents: number;
    devolucionesCents: number;
    pagosSinTarifa: number;
    desgloseRegistrado: ExpectedBySource;
  }>;
  totalGeneral: {
    registradoCents: number;
    entroEnLaCuentaCents: number;
    diferenciaCents: number;
    seCompensaEntreMedios: boolean;
  };
  turnosJugados: DiffPayloadTurno[];
  sinMedioDePago: Array<{ cancha: string; horario: string; puestos: number }>;
  packsVendidos: Array<{
    jugador: string;
    pack: string;
    creditos: number;
    medioPago: string | null;
    montoCents: number;
    nota: string | null;
  }>;
  cargosQueNoSonTurnos: Array<{
    tipo: string;
    etiqueta: string;
    medioPago: string;
    montoCents: number;
  }>;
  premiosTorneosDescontados: Array<{ torneo: string; montoCents: number }>;
  movimientos: Array<{
    id: number;
    operacion: string | null;
    medioPago: string;
    fechaHoraLocal: string;
    horaLocal: string;
    montoCents: number;
    clase: string;
    claseEfectiva: string;
    descripcion: string | null;
    cruceConfirmado: string | null;
    sugerencia: string | null;
    ambiguo: boolean;
    candidatos: string[];
  }>;
  gastosManuales: Array<{
    medioPago: string;
    categoria: string;
    montoCents: number;
    descripcion: string | null;
  }>;
  notasDelDia: string | null;
  aclaraciones: string[];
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

function clock(value: string): string {
  return value.slice(0, 5);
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

function reservationLabel(row: CourtReservationSlot | undefined): { nombre: string | null; tipo: string | null } {
  if (!row || row.reservation_status !== "reserved") return { nombre: null, tipo: null };
  const tipo = row.reservation_source === "fixed"
    ? "Fijo"
    : row.reservation_channel === "whatsapp"
      ? "WhatsApp"
      : row.reservation_channel === "web"
        ? "Online"
        : row.reservation_channel === "admin"
          ? "Administración"
          : "Reserva";
  return { nombre: row.reserved_player_name?.trim() || null, tipo };
}

function localTimes(iso: string | null, timeZone: string): { fechaHoraLocal: string; horaLocal: string } {
  if (!iso) return { fechaHoraLocal: "Sin fecha", horaLocal: "Sin fecha" };
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return { fechaHoraLocal: "Sin fecha", horaLocal: "Sin fecha" };
  const parts = new Intl.DateTimeFormat("es-AR", {
    timeZone,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  const horaLocal = `${part("hour")}:${part("minute")}`;
  return {
    fechaHoraLocal: `${part("day")}/${part("month")}/${part("year")} ${horaLocal}`,
    horaLocal,
  };
}

/** Pasa el día cargado por la conciliación a un payload compacto para el modelo. */
export function buildDiffDayPayload(input: DayForDiffAnalysis): DiffDayPayload {
  const chargeByKey = new Map(input.charges.map((charge) => [charge.key, charge]));
  const nameByMethodId = new Map(input.methods.map((method) => [method.paymentMethodId, method.paymentMethodName]));
  const reservationBySlot = new Map((input.reservations ?? []).map((row) => [row.id, row]));

  const played = [...input.slots]
    .filter((slot) => slot.was_played)
    .sort((a, b) => a.start_time.localeCompare(b.start_time) || (a.court?.name ?? "").localeCompare(b.court?.name ?? "", "es"));

  const turnosJugados: DiffPayloadTurno[] = [];
  const sinMedioDePago: DiffDayPayload["sinMedioDePago"] = [];

  for (const slot of played) {
    const courtName = slot.court?.name ?? "Sin cancha";
    const reserva = reservationLabel(reservationBySlot.get(slot.id));
    const playerSlots: Array<{
      player: CourtSlotWithCourt["player1"];
      method: CourtSlotWithCourt["player1_payment_method"];
      note: string | null;
    }> = [
      { player: slot.player1, method: slot.player1_payment_method, note: slot.player1_note },
      { player: slot.player2, method: slot.player2_payment_method, note: slot.player2_note },
      { player: slot.player3, method: slot.player3_payment_method, note: slot.player3_note },
      { player: slot.player4, method: slot.player4_payment_method, note: slot.player4_note },
    ];
    const puestos: DiffPayloadSeat[] = playerSlots.map((seat, index) => {
      const charge = chargeByKey.get(`seat:${slot.id}:${index + 1}`);
      return {
        puesto: index + 1,
        jugador: personName(seat.player),
        medioPago: seat.method?.name ?? null,
        usaCredito: seat.method?.consumes_slot_credit === true,
        montoEsperadoCents: charge?.amountCents ?? null,
        nota: truncate(seat.note, 200),
      };
    });
    turnosJugados.push({
      cancha: courtName,
      desde: clock(slot.start_time),
      hasta: clock(slot.end_time),
      reserva: reserva.nombre,
      tipoReserva: reserva.tipo,
      nota: truncate(slot.notes, 240),
      puestos,
    });
    const unpaidSeats = puestos.filter((seat) => seat.medioPago == null).length;
    if (unpaidSeats > 0) {
      sinMedioDePago.push({
        cancha: courtName,
        horario: `${clock(slot.start_time)}–${clock(slot.end_time)}`,
        puestos: unpaidSeats,
      });
    }
  }

  const summary = diffSummary(input.methods);
  const reconciling = input.methods.filter((method) => method.reconciles);

  const movimientos = input.methods
    .flatMap((method) =>
      method.rows.map((row) => {
        const { fechaHoraLocal, horaLocal } = localTimes(row.at, input.timezone);
        return {
          id: row.id,
          operacion: row.sourceId,
          medioPago: method.paymentMethodName,
          fechaHoraLocal,
          horaLocal,
          montoCents: row.amountCents,
          clase: row.kind,
          claseEfectiva: row.effectiveKind,
          descripcion: truncate(row.description ?? null, 200),
          cruceConfirmado: row.matched?.label ?? null,
          sugerencia: row.suggestion?.label ?? null,
          ambiguo: row.ambiguous,
          candidatos: row.candidates.slice(0, 8).map((candidate) => candidate.label),
        };
      }),
    )
    .sort((a, b) => a.fechaHoraLocal.localeCompare(b.fechaHoraLocal) || a.id - b.id);

  return {
    fecha: input.date,
    zonaHoraria: input.timezone,
    resumenPorMedio: input.methods.map((method) => ({
      medioPago: method.paymentMethodName,
      concilia: method.reconciles,
      registradoCents: method.expectedCents,
      entroEnLaCuentaCents: method.collectedCents,
      diferenciaCents: method.collectedCents - method.expectedCents,
      rendimientoCents: method.yieldCents,
      retirosCents: method.withdrawalCents,
      devolucionesCents: method.refundCents,
      pagosSinTarifa: method.missingTariff,
      desgloseRegistrado: method.sources,
    })),
    totalGeneral: {
      registradoCents: reconciling.reduce((sum, method) => sum + method.expectedCents, 0),
      entroEnLaCuentaCents: reconciling.reduce((sum, method) => sum + method.collectedCents, 0),
      diferenciaCents: summary.totalDifferenceCents,
      seCompensaEntreMedios: summary.compensatesBetweenMethods,
    },
    turnosJugados,
    sinMedioDePago,
    packsVendidos: [...input.packs]
      .sort((a, b) => a.id - b.id)
      .map((pack) => ({
        jugador: `${pack.first_name} ${pack.last_name}`.trim() || "Sin jugador",
        pack: pack.name,
        creditos: pack.credits,
        medioPago: pack.payment_method_name,
        montoCents: Math.round(Number(pack.amount_paid) * 100),
        nota: truncate(pack.notes, 200),
      })),
    cargosQueNoSonTurnos: input.charges
      .filter((charge) => charge.kind !== "court_seat")
      .map((charge) => ({
        tipo: charge.kind,
        etiqueta: charge.label,
        medioPago: nameByMethodId.get(charge.paymentMethodId) ?? `Método #${charge.paymentMethodId}`,
        montoCents: charge.amountCents,
      })),
    premiosTorneosDescontados: (input.prizes ?? []).map((prize) => ({
      torneo: prize.tournamentName,
      montoCents: prize.prizeCents,
    })),
    movimientos,
    gastosManuales: input.manualExpenses.map((expense) => ({
      medioPago: expense.paymentMethodName,
      categoria: expense.category,
      montoCents: expense.amountCents,
      descripcion: truncate(expense.description, 200),
    })),
    notasDelDia: truncate(input.dayNotes ?? null, 600),
    aclaraciones: [
      "Todos los montos están en centavos de ARS (100 = $1).",
      "Los jugadores suelen transferir al finalizar el turno: la horaLocal de un cobro suele estar cerca del fin del turno (hasta).",
      "Cada medio de pago se analiza por separado: un sobrante en un medio no explica un faltante en otro, aunque el total general dé cero.",
      "Un puesto con usaCredito=true no genera un cobro esperado; uno con medioPago pero montoEsperadoCents=null quedó sin tarifa.",
      "clase/claseEfectiva yield, withdrawal, refund o ignored no son cobros de turnos; los montos negativos son gastos o retiros.",
      "cruceConfirmado es una marca manual ya guardada; sugerencia es el único cargo del mismo monto; ambiguo significa que hay más de un cargo con ese monto y no se puede asegurar cuál es.",
      ...(input.pendingScript
        ? [`Falta aplicar ${input.pendingScript}: las clases y torneos pueden no estar en lo registrado.`]
        : []),
    ],
  };
}

export type DiffConfidence = "alta" | "media" | "baja";

export interface DiffFinding {
  titulo: string;
  explicacion: string;
  confianza: DiffConfidence;
  medioPago: string | null;
  cancha: string | null;
  turnoDesde: string | null;
  turnoHasta: string | null;
  operacion: string | null;
  montoCents: number | null;
  revisionSugerida: string;
}

export interface DiffSlotCrossing {
  medioPago: string;
  cancha: string;
  turnoDesde: string;
  turnoHasta: string;
  pagosEsperados: number;
  transferencias: string[];
  diferenciaCents: number;
  detalle: string;
}

export interface DiffAnalysisResult {
  resumen: string;
  hallazgos: DiffFinding[];
  crucesPorTurno: DiffSlotCrossing[];
  proximosPasos: string[];
}

/** Esquema estricto que se le pide a OpenAI. */
export const DIFF_ANALYSIS_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["resumen", "hallazgos", "crucesPorTurno", "proximosPasos"],
  properties: {
    resumen: { type: "string" },
    hallazgos: {
      type: "array",
      maxItems: 8,
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "titulo",
          "explicacion",
          "confianza",
          "medioPago",
          "cancha",
          "turnoDesde",
          "turnoHasta",
          "operacion",
          "montoCents",
          "revisionSugerida",
        ],
        properties: {
          titulo: { type: "string" },
          explicacion: { type: "string" },
          confianza: { type: "string", enum: ["alta", "media", "baja"] },
          medioPago: { type: ["string", "null"] },
          cancha: { type: ["string", "null"] },
          turnoDesde: { type: ["string", "null"] },
          turnoHasta: { type: ["string", "null"] },
          operacion: { type: ["string", "null"] },
          montoCents: { type: ["integer", "null"] },
          revisionSugerida: { type: "string" },
        },
      },
    },
    crucesPorTurno: {
      type: "array",
      maxItems: 40,
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "medioPago",
          "cancha",
          "turnoDesde",
          "turnoHasta",
          "pagosEsperados",
          "transferencias",
          "diferenciaCents",
          "detalle",
        ],
        properties: {
          medioPago: { type: "string" },
          cancha: { type: "string" },
          turnoDesde: { type: "string" },
          turnoHasta: { type: "string" },
          pagosEsperados: { type: "integer" },
          transferencias: { type: "array", maxItems: 12, items: { type: "string" } },
          diferenciaCents: { type: "integer" },
          detalle: { type: "string" },
        },
      },
    },
    proximosPasos: { type: "array", maxItems: 8, items: { type: "string" } },
  },
} as const;

export const DIFF_ANALYSIS_INSTRUCTIONS = [
  "Sos un analista de conciliación de un club de pádel. Te paso el registro de un día y los movimientos que entraron en las cuentas.",
  "Usá SOLO los datos enviados. No inventes turnos, horarios, nombres, operaciones ni montos. Cada hallazgo debe citar un turno, una operación o un cargo con referencia (en el schema) para que el sistema lo verifique; lo que no se pueda referenciar, no se afirma.",
  "Analizá cada medio de pago por separado y nunca compensés un medio con otro, aunque el total general cierre.",
  "Cruzá los puestos de cada turno con montoEsperadoCents contra los cobros recibidos: los jugadores suelen transferir al terminar el partido, así que compará la horaLocal del cobro con el fin del turno, y tené en cuenta el monto y si el cruce está confirmado, sugerido o es ambiguo.",
  "Explicaciones posibles, en este orden de chequeo: pago recibido sin registrar en el sistema; cobro registrado en un medio pero que entró en otro; turno marcado como jugado con un medio equivocado; monto sin registrar por diferencia de tarifa o seña; movimiento que en realidad es de un pack, una clase o un torneo; rendimiento, retiro o devolución mal clasificado o marcado para ignorar; pago de otro día por el horario de cierre; crédito usado como si fuera cobro.",
  "En crucesPorTurno incluí, por turno y medio que concilia con pagos esperados, una fila con: pagosEsperados = cantidad de puestos de ese turno con montoEsperadoCents en ese medio, transferencias = horas locales (HH:mm) de los cobros atribuibles a ese turno, y diferenciaCents = suma de esas transferencias menos la suma esperada. Solo filas con datos reales.",
  "Escribí en español rioplatense, claro y breve, como para que el encargado del club sepa qué turno o movimiento revisar primero. En resumen, decilo en 2 o 3 frases. En proximosPasos, acciones concretas y ordenadas.",
].join("\n");

export function buildDiffAnalysisInput(payload: DiffDayPayload): string {
  return `Datos del día:\n${JSON.stringify(payload)}\n\nAnalizá dónde está la diferencia de este día y completá el schema.`;
}

function normalizeName(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function textOrNull(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  return text || null;
}

function intOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) ? value : null;
}

/**
 * Normaliza la respuesta del modelo y descarta lo que cita datos que no están
 * en el payload (turno, medio, operación o monto inexistentes). La diferencia
 * de cada cruce se recalcula desde los montos reales.
 */
export function validateDiffAnalysis(raw: unknown, payload: DiffDayPayload): DiffAnalysisResult | null {
  if (!isRecord(raw)) return null;
  const resumen = textOrNull(raw.resumen);
  if (!resumen) return null;

  const slotByKey = new Map<string, DiffPayloadTurno>();
  for (const turno of payload.turnosJugados) {
    slotByKey.set(`${normalizeName(turno.cancha)}|${turno.desde}|${turno.hasta}`, turno);
  }
  const methodByNormalized = new Map<string, string>();
  for (const method of payload.resumenPorMedio) {
    methodByNormalized.set(normalizeName(method.medioPago), method.medioPago);
  }
  const operations = new Set(
    payload.movimientos.map((row) => row.operacion).filter((value): value is string => value != null),
  );
  const amounts = new Set<number>();
  for (const turno of payload.turnosJugados) {
    for (const seat of turno.puestos) {
      if (seat.montoEsperadoCents != null) amounts.add(seat.montoEsperadoCents);
    }
  }
  for (const row of payload.movimientos) {
    amounts.add(row.montoCents);
    amounts.add(Math.abs(row.montoCents));
  }
  for (const charge of payload.cargosQueNoSonTurnos) amounts.add(charge.montoCents);
  for (const pack of payload.packsVendidos) amounts.add(pack.montoCents);

  const collectionsByMethodTime = new Map<string, Map<string, number[]>>();
  for (const row of payload.movimientos) {
    if (row.claseEfectiva !== "collection" || row.montoCents <= 0) continue;
    const byTime = collectionsByMethodTime.get(row.medioPago) ?? new Map<string, number[]>();
    const list = byTime.get(row.horaLocal) ?? [];
    list.push(row.montoCents);
    byTime.set(row.horaLocal, list);
    collectionsByMethodTime.set(row.medioPago, byTime);
  }

  const hallazgos: DiffFinding[] = [];
  if (Array.isArray(raw.hallazgos)) {
    for (const item of raw.hallazgos) {
      if (!isRecord(item) || hallazgos.length >= 8) continue;
      const titulo = textOrNull(item.titulo);
      const explicacion = textOrNull(item.explicacion);
      const revisionSugerida = textOrNull(item.revisionSugerida);
      if (!titulo || !explicacion || !revisionSugerida) continue;

      const medioRaw = textOrNull(item.medioPago);
      const medioPago = medioRaw ? methodByNormalized.get(normalizeName(medioRaw)) ?? null : null;
      if (medioRaw && !medioPago) continue;

      const canchaRaw = textOrNull(item.cancha);
      const turnoDesde = textOrNull(item.turnoDesde);
      const turnoHasta = textOrNull(item.turnoHasta);
      let cancha: string | null = null;
      if (canchaRaw || turnoDesde || turnoHasta) {
        if (!canchaRaw || !turnoDesde || !turnoHasta) continue;
        const turno = slotByKey.get(`${normalizeName(canchaRaw)}|${turnoDesde}|${turnoHasta}`);
        if (!turno) continue;
        cancha = turno.cancha;
      }

      const operacion = textOrNull(item.operacion);
      if (operacion && !operations.has(operacion)) continue;

      const montoCents = intOrNull(item.montoCents);
      if (item.montoCents != null && montoCents == null) continue;
      if (montoCents != null && !amounts.has(montoCents) && !amounts.has(Math.abs(montoCents))) continue;

      const confianza = item.confianza === "alta" || item.confianza === "media" ? item.confianza : "baja";
      hallazgos.push({
        titulo: truncate(titulo, 160) ?? titulo,
        explicacion: truncate(explicacion, 600) ?? explicacion,
        confianza,
        medioPago,
        cancha,
        turnoDesde: cancha ? turnoDesde : null,
        turnoHasta: cancha ? turnoHasta : null,
        operacion,
        montoCents,
        revisionSugerida: truncate(revisionSugerida, 300) ?? revisionSugerida,
      });
    }
  }

  const crucesPorTurno: DiffSlotCrossing[] = [];
  const seenCrossings = new Set<string>();
  if (Array.isArray(raw.crucesPorTurno)) {
    for (const item of raw.crucesPorTurno) {
      if (!isRecord(item) || crucesPorTurno.length >= 40) continue;
      const medioRaw = textOrNull(item.medioPago);
      const canchaRaw = textOrNull(item.cancha);
      const turnoDesde = textOrNull(item.turnoDesde);
      const turnoHasta = textOrNull(item.turnoHasta);
      const pagosEsperados = intOrNull(item.pagosEsperados);
      if (!medioRaw || !canchaRaw || !turnoDesde || !turnoHasta || pagosEsperados == null) continue;
      const medioPago = methodByNormalized.get(normalizeName(medioRaw));
      const turno = slotByKey.get(`${normalizeName(canchaRaw)}|${turnoDesde}|${turnoHasta}`);
      if (!medioPago || !turno) continue;

      const expectedSeats = turno.puestos.filter(
        (seat) => seat.medioPago != null && normalizeName(seat.medioPago) === normalizeName(medioPago) && seat.montoEsperadoCents != null,
      );
      if (pagosEsperados !== expectedSeats.length) continue;
      const expectedSum = expectedSeats.reduce((sum, seat) => sum + (seat.montoEsperadoCents ?? 0), 0);

      const seenKey = `${normalizeName(medioPago)}|${normalizeName(turno.cancha)}|${turnoDesde}|${turnoHasta}`;
      if (seenCrossings.has(seenKey)) continue;

      const rawTimes = Array.isArray(item.transferencias)
        ? item.transferencias.filter((value): value is string => typeof value === "string")
        : [];
      const queues = new Map<string, number[]>(
        Array.from((collectionsByMethodTime.get(medioPago) ?? new Map<string, number[]>()).entries()).map(
          ([hora, montos]) => [hora, [...montos]] as const,
        ),
      );
      let attributedSum = 0;
      let valid = true;
      for (const hora of rawTimes) {
        const queue = queues.get(hora);
        const monto = queue?.shift();
        if (monto == null) {
          valid = false;
          break;
        }
        attributedSum += monto;
      }
      if (!valid) continue;
      seenCrossings.add(seenKey);
      crucesPorTurno.push({
        medioPago,
        cancha: turno.cancha,
        turnoDesde: turno.desde,
        turnoHasta: turno.hasta,
        pagosEsperados,
        transferencias: rawTimes,
        diferenciaCents: attributedSum - expectedSum,
        detalle: truncate(textOrNull(item.detalle), 240) ?? "",
      });
    }
  }

  const proximosPasos = (Array.isArray(raw.proximosPasos) ? raw.proximosPasos : [])
    .map((value) => truncate(textOrNull(value), 300))
    .filter((value): value is string => value != null)
    .slice(0, 8);

  return { resumen: truncate(resumen, 1200) ?? resumen, hallazgos, crucesPorTurno, proximosPasos };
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

/** Motivo que puede ver el usuario. El detalle de Google queda solo en el log. */
function upstreamMessage(status: number, detail: string): string {
  if (status === 401 || status === 403 || /api key/i.test(detail)) {
    return `Gemini rechazó la clave (${status}). Revisá GEMINI_API_KEY en el servidor.`;
  }
  if (status === 404) return "Gemini no encontró el modelo (404). Revisá GEMINI_MODEL en el servidor.";
  if (status === 429) return "Se alcanzó el límite de uso de Gemini (429). Probá más tarde o revisá la cuota de la clave.";
  if (status >= 500) return `Gemini no está disponible en este momento (${status}). Probá de nuevo en un rato.`;
  return `Gemini rechazó la consulta (${status}). El detalle está en el log del servidor.`;
}

/** Consulta a Google Gemini con salida JSON validada por schema. Devuelve el JSON ya parseado, sin validar referencias. */
export async function analyzeDayDiff(
  payload: DiffDayPayload,
  options: { apiKey: string; model: string; fetchFn?: typeof fetch; timeoutMs?: number },
): Promise<unknown> {
  const fetchFn = options.fetchFn ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 55_000);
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
            parts: [{ text: buildDiffAnalysisInput(payload) }],
          },
        ],
        generationConfig: {
          responseMimeType: "application/json",
          responseJsonSchema: DIFF_ANALYSIS_JSON_SCHEMA,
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
