export const dynamic = "force-dynamic";
import { publicFailureMessage } from "@/lib/api-error";

import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/require-permission";
import { ClubContextError, clubIdForUser } from "@/lib/clubs/actor-club";
import { businessClockOf, loadClubSchedule } from "@/lib/clubs/load-club";
import { businessDayRange } from "@/lib/clubs/schedule";
import { createServiceClient } from "@/lib/supabase/service";
import { buffetMethodsForBalance, isBuffetPaymentScope } from "@/lib/finance/payment-credentials";
import {
  chargeKey,
  crossSettlements,
  type ExpectedCharge,
  type SettlementMarkInput,
  type SettlementMovement,
} from "@/lib/finance/settlement-match";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MATCH_SCRIPT = "scripts/add-mp-settlement-matches.sql";
const ORDER_SCRIPT = "scripts/add-mp-settlement-order-matches.sql";
const ROWS_SCRIPT = "scripts/add-mp-settlement-rows.sql";
const FLAG_SCRIPT = "scripts/add-payment-method-mercadopago.sql";
const MARK_KINDS = new Set(["order", "yield", "withdrawal", "ignored"]);

function missingTable(error: { code?: string; message?: string } | null, name: string): boolean {
  if (!error) return false;
  return error.code === "42P01" || error.code === "PGRST205" || (error.message ?? "").includes(name);
}

function missingOrderColumn(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return error.code === "42703" || error.code === "PGRST204" || /order_id/i.test(error.message ?? "");
}

function pesosToCents(value: unknown): number | null {
  if (value == null || value === "") return null;
  const amount = Number(value);
  if (!Number.isFinite(amount)) return null;
  return Math.round(amount * 100);
}

function failure(error: unknown) {
  if (error instanceof ClubContextError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  const message = error instanceof Error ? error.message : "Internal server error";
  const status = message === "Unauthorized" ? 401 : message === "Forbidden" ? 403 : 500;
  return NextResponse.json({ error: status >= 500 ? publicFailureMessage(error) : message }, { status });
}

async function allowMatch(level: "read" | "write") {
  const closure = await requirePermission("closures.daily", level);
  if (closure.ok || closure.response.status === 401) return closure;
  return requirePermission("finance.manage", level);
}

async function dayContext(userId: string, date: string) {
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
  if (methods.error) return { error: NextResponse.json({ error: publicFailureMessage(methods.error) }, { status: 500 }) };

  const listed = (methods.data ?? []).map((method) => ({
    id: Number(method.id),
    name: String(method.name ?? "Medio"),
    scope: String(method.scope),
    is_active: method.is_active !== false,
    is_mercadopago: method.is_mercadopago === true,
  }));
  const buffetIds = new Set(listed.filter((method) => isBuffetPaymentScope(method.scope)).map((method) => method.id));
  const { start, end } = businessDayRange(date, businessClockOf(club));

  const sales = await service
    .from("transactions")
    .select("id, amount, payment_method_id, order_id")
    .eq("club_id", clubId)
    .eq("type", "income")
    .eq("status", "completed")
    .not("order_id", "is", null)
    .gte("created_at", start.toISOString())
    .lt("created_at", end.toISOString());
  if (sales.error) return { error: NextResponse.json({ error: publicFailureMessage(sales.error) }, { status: 500 }) };

  const charges: ExpectedCharge[] = [];
  for (const sale of sales.data ?? []) {
    const paymentMethodId = sale.payment_method_id == null ? null : Number(sale.payment_method_id);
    if (paymentMethodId == null || !buffetIds.has(paymentMethodId)) continue;
    const amountCents = pesosToCents(sale.amount);
    if (amountCents == null || amountCents <= 0) continue;
    const orderId = Number(sale.id);
    const ticket = sale.order_id == null ? orderId : Number(sale.order_id);
    charges.push({
      key: chargeKey({ kind: "order", courtSlotId: null, seatIndex: null, packId: null, orderId }),
      kind: "order",
      paymentMethodId,
      amountCents,
      courtSlotId: null,
      seatIndex: null,
      packId: null,
      orderId,
      label: `Venta #${ticket}`,
    });
  }

  const usedIds = new Set(charges.map((charge) => charge.paymentMethodId));
  const visible = buffetMethodsForBalance(listed, usedIds).sort((a, b) => a.name.localeCompare(b.name, "es"));
  const visibleIds = visible.map((method) => method.id);
  const mpIds = visible.filter((method) => method.is_mercadopago).map((method) => method.id);
  const names = new Map(visible.map((method) => [method.id, method.name]));
  const reconciles = new Set(mpIds);

  let movements: SettlementMovement[] = [];
  if (mpIds.length > 0) {
    const probe = await service.from("mp_settlement_matches").select("id").eq("club_id", clubId).limit(1);
    if (missingTable(probe.error, "mp_settlement_matches")) {
      return { error: NextResponse.json({ error: `Falta aplicar ${MATCH_SCRIPT}` }, { status: 503 }) };
    }
    if (probe.error) return { error: NextResponse.json({ error: publicFailureMessage(probe.error) }, { status: 500 }) };
    // Con "*", si la columna description todavía no existe, el cierre sigue andando.
    const stored = await service
      .from("mp_settlement_rows")
      .select("*")
      .eq("club_id", clubId)
      .in("payment_method_id", mpIds)
      .gte("transaction_date", start.toISOString())
      .lt("transaction_date", end.toISOString());
    if (missingTable(stored.error, "mp_settlement_rows")) {
      return { error: NextResponse.json({ error: `Falta aplicar ${ROWS_SCRIPT}` }, { status: 503 }) };
    }
    if (stored.error) return { error: NextResponse.json({ error: publicFailureMessage(stored.error) }, { status: 500 }) };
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
  let marks: SettlementMarkInput[] = [];
  if (rowIds.length > 0) {
    const storedMarks = await service
      .from("mp_settlement_matches")
      .select("settlement_row_id, kind, court_slot_id, seat_index, pack_id, order_id")
      .eq("club_id", clubId)
      .in("settlement_row_id", rowIds);
    if (missingTable(storedMarks.error, "mp_settlement_matches")) {
      return { error: NextResponse.json({ error: `Falta aplicar ${MATCH_SCRIPT}` }, { status: 503 }) };
    }
    if (missingOrderColumn(storedMarks.error)) {
      return { error: NextResponse.json({ error: `Falta aplicar ${ORDER_SCRIPT}` }, { status: 503 }) };
    }
    if (storedMarks.error) return { error: NextResponse.json({ error: publicFailureMessage(storedMarks.error) }, { status: 500 }) };
    marks = (storedMarks.data ?? []).map((mark) => ({
      rowId: Number(mark.settlement_row_id),
      kind: mark.kind as SettlementMarkInput["kind"],
      courtSlotId: mark.court_slot_id == null ? null : Number(mark.court_slot_id),
      seatIndex: mark.seat_index == null ? null : Number(mark.seat_index),
      packId: mark.pack_id == null ? null : Number(mark.pack_id),
      orderId: mark.order_id == null ? null : Number(mark.order_id),
    }));
  }

  const methodsOut = crossSettlements({
    paymentMethodIds: visibleIds,
    charges,
    rows: movements,
    marks,
  }).map((method) => ({
    ...method,
    paymentMethodName: names.get(method.paymentMethodId) ?? `Método #${method.paymentMethodId}`,
    missingTariff: 0,
    reconciles: reconciles.has(method.paymentMethodId),
  }));

  return {
    service,
    clubId,
    timezone: club.timezone,
    methods: methodsOut,
    paymentMethods: visible.map((method) => ({ id: method.id, name: method.name })),
    charges,
    movements,
    marks,
  };
}

export async function GET(request: Request) {
  try {
    const auth = await allowMatch("read");
    if (!auth.ok) return auth.response;
    const date = new URL(request.url).searchParams.get("date") ?? "";
    if (!DATE.test(date)) return NextResponse.json({ error: "La fecha no es válida." }, { status: 400 });
    const day = await dayContext(auth.userId, date);
    if ("error" in day) return day.error;
    return NextResponse.json({ timezone: day.timezone, methods: day.methods, paymentMethods: day.paymentMethods });
  } catch (error) {
    return failure(error);
  }
}

export async function PUT(request: Request) {
  try {
    const auth = await allowMatch("write");
    if (!auth.ok) return auth.response;
    const body = (await request.json().catch(() => null)) as {
      date?: unknown;
      rowId?: unknown;
      mark?: { kind?: unknown; orderId?: unknown } | null;
    } | null;
    const date = String(body?.date ?? "");
    const rowId = Number(body?.rowId);
    if (!DATE.test(date) || !Number.isInteger(rowId) || rowId <= 0) {
      return NextResponse.json({ error: "Elegí el día y el movimiento." }, { status: 400 });
    }

    const day = await dayContext(auth.userId, date);
    if ("error" in day) return day.error;
    const movement = day.movements.find((row) => row.id === rowId);
    if (!movement) {
      return NextResponse.json({ error: "Ese movimiento no es de este día." }, { status: 404 });
    }

    if (body?.mark == null) {
      const removed = await day.service
        .from("mp_settlement_matches")
        .delete()
        .eq("club_id", day.clubId)
        .eq("settlement_row_id", rowId);
      if (removed.error) return NextResponse.json({ error: publicFailureMessage(removed.error) }, { status: 500 });
      return NextResponse.json({ ok: true });
    }

    const kind = String(body.mark.kind ?? "");
    if (!MARK_KINDS.has(kind)) {
      return NextResponse.json({ error: "Esa marca no es válida." }, { status: 400 });
    }
    const mark: SettlementMarkInput = {
      rowId,
      kind: kind as SettlementMarkInput["kind"],
      courtSlotId: null,
      seatIndex: null,
      packId: null,
      orderId: kind === "order" ? Number(body.mark.orderId) : null,
    };
    if (kind === "order") {
      const preview = crossSettlements({
        paymentMethodIds: [movement.paymentMethodId],
        charges: day.charges,
        rows: day.movements,
        marks: day.marks.filter((item) => item.rowId !== rowId),
      });
      const line = preview[0]?.rows.find((row) => row.id === rowId);
      const key = chargeKey({ kind: "order", courtSlotId: null, seatIndex: null, packId: null, orderId: mark.orderId });
      if (!line?.candidates.some((candidate) => candidate.key === key)) {
        return NextResponse.json({ error: "Esa venta no coincide con el monto, o ya está marcada." }, { status: 400 });
      }
    }

    const saved = await day.service.from("mp_settlement_matches").upsert({
      club_id: day.clubId,
      settlement_row_id: rowId,
      kind: mark.kind,
      court_slot_id: null,
      seat_index: null,
      pack_id: null,
      order_id: mark.orderId,
      user_uid: auth.userId,
      updated_at: new Date().toISOString(),
    }, { onConflict: "settlement_row_id" });
    if (missingTable(saved.error, "mp_settlement_matches")) {
      return NextResponse.json({ error: `Falta aplicar ${MATCH_SCRIPT}` }, { status: 503 });
    }
    if (missingOrderColumn(saved.error)) {
      return NextResponse.json({ error: `Falta aplicar ${ORDER_SCRIPT}` }, { status: 503 });
    }
    if (saved.error) return NextResponse.json({ error: publicFailureMessage(saved.error) }, { status: 500 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return failure(error);
  }
}
