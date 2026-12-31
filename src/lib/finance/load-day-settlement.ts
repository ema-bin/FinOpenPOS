import { NextResponse } from "next/server";
import { clubIdForUser } from "@/lib/clubs/actor-club";
import { loadClubSchedule } from "@/lib/clubs/load-club";
import { businessDayRange, courtDayClock } from "@/lib/clubs/schedule";
import { courtTariffCents } from "@/lib/court-balance";
import { courtMethodsForBalance, isCourtPaymentScope } from "@/lib/finance/payment-credentials";
import { loadClassTournamentCharges } from "@/lib/finance/class-tournament-charges";
import { loadSettlementMarks } from "@/lib/finance/settlement-marks";
import {
  chargeFromSeat,
  chargeKey,
  crossSettlements,
  expectedBySource,
  type ExpectedCharge,
  type SettlementMovement,
} from "@/lib/finance/settlement-match";
import { createRepositories } from "@/lib/repository-factory";
import { methodConsumesCredit } from "@/lib/slot-credits";
import { createServiceClient } from "@/lib/supabase/service";
import type { CourtSlotWithCourt } from "@/models/db/court";

export const MATCH_SCRIPT = "scripts/add-mp-settlement-matches.sql";
const ROWS_SCRIPT = "scripts/add-mp-settlement-rows.sql";
const FLAG_SCRIPT = "scripts/add-payment-method-mercadopago.sql";

export function missingSettlementTable(
  error: { code?: string; message?: string } | null,
  name: string,
): boolean {
  if (!error) return false;
  return error.code === "42P01" || error.code === "PGRST205" || (error.message ?? "").includes(name);
}

function pesosToCents(value: unknown): number | null {
  if (value == null || value === "") return null;
  const amount = Number(value);
  if (!Number.isFinite(amount)) return null;
  return Math.round(amount * 100);
}

function clock(value: string): string {
  return value.slice(0, 5);
}

/**
 * Totales del día para la conciliación de canchas: lo registrado en turnos,
   packs, clases y torneos cruzado contra los movimientos de Mercado Pago.
 * Lo comparten la pantalla de conciliación y el análisis de diferencias.
 */
export async function loadDaySettlement(userId: string, date: string) {
  const service = createServiceClient();
  const clubId = await clubIdForUser(service, userId);
  const club = await loadClubSchedule(service, clubId);
  const methods = await service
    .from("payment_methods")
    .select("id, name, scope, is_active, is_mercadopago")
    .eq("club_id", clubId);
  if (methods.error && (methods.error.code === "42703" || /is_mercadopago/i.test(methods.error.message ?? ""))) {
    return { error: NextResponse.json({ error: `Falta aplicar ${FLAG_SCRIPT}` }, { status: 503 }) };
  }
  if (methods.error) return { error: NextResponse.json({ error: methods.error.message }, { status: 500 }) };

  const listed = (methods.data ?? []).map((method) => ({
    id: Number(method.id),
    name: String(method.name ?? "Medio"),
    scope: String(method.scope),
    is_active: method.is_active !== false,
    is_mercadopago: method.is_mercadopago === true,
  }));
  const courtIds = new Set(listed.filter((method) => isCourtPaymentScope(method.scope)).map((method) => method.id));
  const { start, end } = businessDayRange(date, courtDayClock(club.timezone));

  const repos = await createRepositories();
  const [slots, tariffs, packs] = await Promise.all([
    repos.courtSlots.findByDate(date),
    repos.courtPricing.findCovering(date),
    repos.slotCredits.listSales(date, date),
  ]);
  const tariffRows = tariffs.map((row) => ({
    courtId: row.court_id,
    startTime: row.start_time,
    endTime: row.end_time,
    pricePerPlayer: row.price_per_player,
    validFrom: row.valid_from ?? "1970-01-01",
    validUntil: row.valid_until ?? null,
  }));

  const charges: ExpectedCharge[] = [];
  const missingTariff = new Map<number, number>();
  for (const slot of slots) {
    if (!slot.was_played) continue;
    const courtName = slot.court?.name ?? "Sin cancha";
    const timeRange = `${clock(slot.start_time)}–${clock(slot.end_time)}`;
    const seats: Array<[number, CourtSlotWithCourt["player1_payment_method"]]> = [
      [1, slot.player1_payment_method],
      [2, slot.player2_payment_method],
      [3, slot.player3_payment_method],
      [4, slot.player4_payment_method],
    ];
    for (const [seatIndex, method] of seats) {
      if (!method || !courtIds.has(method.id)) continue;
      const amountCents = courtTariffCents(tariffRows, slot.court?.id ?? slot.court_id ?? null, slot.start_time, date);
      const charge = chargeFromSeat({
        paymentMethodId: method.id,
        consumesCredit: methodConsumesCredit(method),
        amountCents,
        courtSlotId: slot.id,
        seatIndex,
        label: `${courtName} ${timeRange}`,
      });
      if (charge === "skip") continue;
      if (charge === "missing") {
        missingTariff.set(method.id, (missingTariff.get(method.id) ?? 0) + 1);
        continue;
      }
      charges.push(charge);
    }
  }
  for (const pack of packs) {
    if (pack.payment_method_id == null || !courtIds.has(pack.payment_method_id)) continue;
    const amountCents = pesosToCents(pack.amount_paid);
    if (amountCents == null) continue;
    const player = `${pack.first_name} ${pack.last_name}`.trim() || "Sin jugador";
    charges.push({
      key: chargeKey({ kind: "pack", courtSlotId: null, seatIndex: null, packId: pack.id }),
      kind: "pack",
      paymentMethodId: pack.payment_method_id,
      amountCents,
      courtSlotId: null,
      seatIndex: null,
      packId: pack.id,
      orderId: null,
      label: `${player} · ${pack.name}`,
    });
  }

  const extra = await loadClassTournamentCharges(service, club, date, date);
  charges.push(...extra.charges);

  const usedIds = new Set(charges.map((charge) => charge.paymentMethodId));
  const visible = courtMethodsForBalance(listed, usedIds)
    .sort((a, b) => a.name.localeCompare(b.name, "es"));
  const visibleIds = visible.map((method) => method.id);
  const mpIds = visible.filter((method) => method.is_mercadopago).map((method) => method.id);
  const names = new Map(visible.map((method) => [method.id, method.name]));
  const reconciles = new Set(mpIds);

  let movements: SettlementMovement[] = [];
  if (mpIds.length > 0) {
    const probe = await service.from("mp_settlement_matches").select("id").eq("club_id", clubId).limit(1);
    if (missingSettlementTable(probe.error, "mp_settlement_matches")) {
      return { error: NextResponse.json({ error: `Falta aplicar ${MATCH_SCRIPT}` }, { status: 503 }) };
    }
    if (probe.error) return { error: NextResponse.json({ error: probe.error.message }, { status: 500 }) };
    const stored = await service
      .from("mp_settlement_rows")
      .select("*")
      .eq("club_id", clubId)
      .in("payment_method_id", mpIds)
      .gte("transaction_date", start.toISOString())
      .lt("transaction_date", end.toISOString());
    if (missingSettlementTable(stored.error, "mp_settlement_rows")) {
      return { error: NextResponse.json({ error: `Falta aplicar ${ROWS_SCRIPT}` }, { status: 503 }) };
    }
    if (stored.error) return { error: NextResponse.json({ error: stored.error.message }, { status: 500 }) };
    movements = (stored.data ?? []).flatMap((row) => {
      const amountCents = pesosToCents(row.transaction_amount);
      if (amountCents == null) return [];
      return [{
        id: Number(row.id),
        paymentMethodId: Number(row.payment_method_id),
        sourceId: row.source_id == null ? null : String(row.source_id),
        transactionType: row.transaction_type == null ? null : String(row.transaction_type),
        paymentMethodType: row.payment_method_type == null ? null : String(row.payment_method_type),
        businessUnit: row.business_unit == null ? null : String(row.business_unit),
        subUnit: row.sub_unit == null ? null : String(row.sub_unit),
        amountCents,
        at: row.transaction_date == null ? null : String(row.transaction_date),
        description: row.description == null ? null : String(row.description),
        expenseCategory: row.expense_category === "withdrawal" ? ("withdrawal" as const) : ("expense" as const),
        linkedPaymentMethodId: row.linked_payment_method_id == null ? null : Number(row.linked_payment_method_id),
      }];
    });
  }

  const rowIds = movements.map((row) => row.id);
  const { marks, error: marksError } = await loadSettlementMarks(service, clubId, rowIds);
  if (missingSettlementTable(marksError, "mp_settlement_matches")) {
    return { error: NextResponse.json({ error: `Falta aplicar ${MATCH_SCRIPT}` }, { status: 503 }) };
  }
  if (marksError) return { error: NextResponse.json({ error: marksError.message }, { status: 500 }) };

  const totalPrizeCents = extra.prizes.reduce((total, prize) => total + prize.prizeCents, 0);
  const methodsOut = crossSettlements({
    paymentMethodIds: visibleIds,
    charges,
    rows: movements,
    marks,
  }).map((method) => {
    const methodPrizes = method.paymentMethodId === extra.cashPaymentMethodId ? totalPrizeCents : 0;
    const sources = expectedBySource(charges.filter((charge) => charge.paymentMethodId === method.paymentMethodId));
    return {
      ...method,
      expectedCents: method.expectedCents - methodPrizes,
      paymentMethodName: names.get(method.paymentMethodId) ?? `Método #${method.paymentMethodId}`,
      missingTariff: missingTariff.get(method.paymentMethodId) ?? 0,
      reconciles: reconciles.has(method.paymentMethodId),
      sources: methodPrizes > 0 ? { ...sources, prizesCents: methodPrizes } : sources,
    };
  });

  const manualRes = await service
    .from("court_manual_expenses")
    .select("id, expense_date, payment_method_id, category, amount_cents, description")
    .eq("club_id", clubId)
    .eq("expense_date", date)
    .order("id", { ascending: true });
  const manualExpenses = missingSettlementTable(manualRes.error, "court_manual_expenses")
    ? []
    : (manualRes.data ?? []).map((row) => {
        const paymentMethodId = Number(row.payment_method_id);
        return {
          id: Number(row.id),
          expenseDate: String(row.expense_date),
          paymentMethodId,
          paymentMethodName: names.get(paymentMethodId) ?? "Medio",
          category: row.category === "withdrawal" ? ("withdrawal" as const) : ("expense" as const),
          amountCents: -Number(row.amount_cents),
          description: row.description == null ? null : String(row.description),
        };
      });
  if (manualRes.error && !missingSettlementTable(manualRes.error, "court_manual_expenses")) {
    return { error: NextResponse.json({ error: manualRes.error.message }, { status: 500 }) };
  }

  return {
    service,
    clubId,
    timezone: club.timezone,
    methods: methodsOut,
    paymentMethods: visible.map((method) => ({ id: method.id, name: method.name })),
    manualExpenses,
    charges,
    movements,
    marks,
    slots,
    packs,
    prizes: extra.prizes,
    pendingScript: extra.pendingScript,
  };
}
