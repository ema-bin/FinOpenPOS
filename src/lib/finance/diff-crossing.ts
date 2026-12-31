import { minutesOfClock } from "@/lib/clubs/schedule";
import type { ExpectedCharge, SettlementCrossMethod } from "@/lib/finance/settlement-match";
import type { CourtSlotWithCourt } from "@/models/db/court";

export type CrossingTransfer = {
  operacion: string | null;
  hora: string;
  montoCents: number;
  /** true si alguien ya marcó ese cruce a mano. */
  confirmada: boolean;
};

export type CrossingSlot = {
  courtSlotId: number;
  cancha: string;
  desde: string;
  hasta: string;
  reserva: string | null;
  pagosEsperados: number;
  esperadoCents: number;
  transferencias: CrossingTransfer[];
  diferenciaCents: number;
};

export type MethodCrossing = {
  medioPago: string;
  esperadoCents: number;
  entroCents: number;
  diferenciaCents: number;
  turnos: CrossingSlot[];
  /** Packs, clases y torneos: no tienen horario, se cruzan solo por monto. */
  otrosCargos: Array<{ etiqueta: string; montoCents: number; transferencia: CrossingTransfer | null }>;
  cobrosSinAsignar: CrossingTransfer[];
};

type CrossingMethod = SettlementCrossMethod & { paymentMethodName: string; reconciles: boolean };

/** El día de canchas corta a las 03:00: antes de esa hora, el turno es de la madrugada siguiente. */
const DAY_CUT_MINUTES = 180;
/** Dejar algo sin asignar cuesta esto. Un cobro y un turno a más del doble de minutos no se unen. */
const SKIP_COST = 150;

function localMoment(iso: string | null, date: string, timeZone: string): { hora: string; minute: number | null } {
  const at = iso ? new Date(iso) : null;
  if (!at || Number.isNaN(at.getTime())) return { hora: "Sin hora", minute: null };
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(at);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  const hora = `${part("hour")}:${part("minute")}`;
  const days = Math.round(
    (Date.parse(`${part("year")}-${part("month")}-${part("day")}T00:00:00Z`) - Date.parse(`${date}T00:00:00Z`)) / 86_400_000,
  );
  return { hora, minute: days * 1440 + minutesOfClock(hora) };
}

function slotMinutes(slot: CourtSlotWithCourt): { start: number; end: number } {
  let start = minutesOfClock(slot.start_time);
  let end = minutesOfClock(slot.end_time);
  if (end <= start) end += 1440;
  if (start < DAY_CUT_MINUTES) {
    start += 1440;
    end += 1440;
  }
  return { start, end };
}

type Seat = { slotId: number; end: number; amountCents: number };
type Timed = { minute: number; amountCents: number };

/**
 * Une cobros con puestos respetando el orden del día y minimizando la distancia
 * al fin del turno. Un cobro puede cubrir varios puestos del mismo turno.
 * Devuelve el turno de cada cobro, o null si quedó sin asignar.
 */
export function alignTransfers(seats: Seat[], transfers: Timed[]): Array<number | null> {
  const rows = seats.length;
  const cols = transfers.length;
  const cost = Array.from({ length: rows + 1 }, () => new Array<number>(cols + 1).fill(0));
  // 0: saltear puesto; -1: saltear cobro; k > 0: el cobro cubre k puestos.
  const step = Array.from({ length: rows + 1 }, () => new Array<number>(cols + 1).fill(0));
  for (let i = rows; i >= 0; i -= 1) {
    for (let j = cols; j >= 0; j -= 1) {
      if (i === rows && j === cols) continue;
      let best = Number.POSITIVE_INFINITY;
      let choice = 0;
      if (i < rows) {
        best = SKIP_COST + cost[i + 1][j];
      }
      if (j < cols && SKIP_COST + cost[i][j + 1] < best) {
        best = SKIP_COST + cost[i][j + 1];
        choice = -1;
      }
      if (i < rows && j < cols) {
        const distance = Math.abs(transfers[j].minute - seats[i].end);
        let sum = 0;
        for (let k = 1; i + k <= rows && seats[i + k - 1].slotId === seats[i].slotId; k += 1) {
          sum += seats[i + k - 1].amountCents;
          if (sum > transfers[j].amountCents) break;
          if (sum === transfers[j].amountCents && distance + cost[i + k][j + 1] <= best) {
            best = distance + cost[i + k][j + 1];
            choice = k;
          }
        }
      }
      cost[i][j] = best;
      step[i][j] = choice;
    }
  }

  const result: Array<number | null> = new Array(cols).fill(null);
  let i = 0;
  let j = 0;
  while (i < rows || j < cols) {
    const choice = step[i][j];
    if (choice > 0) {
      result[j] = seats[i].slotId;
      i += choice;
      j += 1;
    } else if (choice === -1) {
      j += 1;
    } else {
      i += 1;
    }
  }
  return result;
}

/** Cruce por horario de los medios que concilian y tienen diferencia. El efectivo no entra. */
export function crossByTime(input: {
  date: string;
  timezone: string;
  methods: CrossingMethod[];
  charges: ExpectedCharge[];
  slots: CourtSlotWithCourt[];
  reservationNames?: Map<number, string>;
}): MethodCrossing[] {
  const slotById = new Map(input.slots.map((slot) => [slot.id, slot]));

  return input.methods
    .filter((method) => method.reconciles && method.collectedCents !== method.expectedCents)
    .map((method) => {
      const charges = input.charges.filter((charge) => charge.paymentMethodId === method.paymentMethodId);
      const turnos = new Map<number, CrossingSlot & { start: number; end: number }>();
      const otherCharges: ExpectedCharge[] = [];
      for (const charge of charges) {
        const slot = charge.courtSlotId == null ? undefined : slotById.get(charge.courtSlotId);
        if (!slot) {
          otherCharges.push(charge);
          continue;
        }
        const turno = turnos.get(slot.id) ?? {
          ...slotMinutes(slot),
          courtSlotId: slot.id,
          cancha: slot.court?.name ?? "Sin cancha",
          desde: slot.start_time.slice(0, 5),
          hasta: slot.end_time.slice(0, 5),
          reserva: input.reservationNames?.get(slot.id) ?? null,
          pagosEsperados: 0,
          esperadoCents: 0,
          transferencias: [],
          diferenciaCents: 0,
        };
        turno.pagosEsperados += 1;
        turno.esperadoCents += charge.amountCents;
        turnos.set(slot.id, turno);
      }

      const otrosCargos: Array<MethodCrossing["otrosCargos"][number] & { key: string }> = otherCharges.map((charge) => ({
        key: charge.key,
        etiqueta: charge.label,
        montoCents: charge.amountCents,
        transferencia: null,
      }));
      const chargeKeys = new Set(charges.map((charge) => charge.key));
      const taken = new Set<string>();
      const pending: Array<CrossingTransfer & { minute: number | null }> = [];
      for (const row of method.rows) {
        if (row.effectiveKind !== "collection" || row.amountCents <= 0) continue;
        const { hora, minute } = localMoment(row.at, input.date, input.timezone);
        const transfer: CrossingTransfer = { operacion: row.sourceId, hora, montoCents: row.amountCents, confirmada: false };
        const matched = row.matched && chargeKeys.has(row.matched.key) && !taken.has(row.matched.key) ? row.matched : null;
        if (!matched) {
          pending.push({ ...transfer, minute });
          continue;
        }
        taken.add(matched.key);
        const confirmed = { ...transfer, confirmada: true };
        const turno = matched.courtSlotId == null ? undefined : turnos.get(matched.courtSlotId);
        if (turno) turno.transferencias.push(confirmed);
        else {
          const other = otrosCargos.find((charge) => charge.key === matched.key);
          if (other) other.transferencia = confirmed;
        }
      }

      const seats: Seat[] = charges
        .flatMap((charge) => {
          const turno = charge.courtSlotId == null ? undefined : turnos.get(charge.courtSlotId);
          if (!turno || taken.has(charge.key)) return [];
          return [{ slotId: turno.courtSlotId, end: turno.end, amountCents: charge.amountCents }];
        })
        .sort((a, b) => a.end - b.end || a.slotId - b.slotId);
      const timed = pending
        .flatMap((transfer) => (transfer.minute == null ? [] : [{ transfer, minute: transfer.minute, amountCents: transfer.montoCents }]))
        .sort((a, b) => a.minute - b.minute);
      const assigned = alignTransfers(seats, timed);

      const strip = ({ operacion, hora, montoCents, confirmada }: CrossingTransfer): CrossingTransfer =>
        ({ operacion, hora, montoCents, confirmada });
      const loose: CrossingTransfer[] = pending.filter((transfer) => transfer.minute == null).map(strip);
      timed.forEach(({ transfer }, index) => {
        const slotId = assigned[index];
        const turno = slotId == null ? undefined : turnos.get(slotId);
        if (turno) turno.transferencias.push(strip(transfer));
        else loose.push(strip(transfer));
      });

      const cobrosSinAsignar = loose.filter((transfer) => {
        const other = otrosCargos.find((charge) => charge.transferencia == null && charge.montoCents === transfer.montoCents);
        if (!other) return true;
        other.transferencia = transfer;
        return false;
      });

      return {
        medioPago: method.paymentMethodName,
        esperadoCents: method.expectedCents,
        entroCents: method.collectedCents,
        diferenciaCents: method.collectedCents - method.expectedCents,
        turnos: Array.from(turnos.values())
          .sort((a, b) => a.start - b.start || a.cancha.localeCompare(b.cancha, "es"))
          .map(({ start: _start, end: _end, ...turno }) => ({
            ...turno,
            diferenciaCents: turno.transferencias.reduce((sum, row) => sum + row.montoCents, 0) - turno.esperadoCents,
          })),
        otrosCargos: otrosCargos.map(({ etiqueta, montoCents, transferencia }) => ({ etiqueta, montoCents, transferencia })),
        cobrosSinAsignar,
      };
    });
}
