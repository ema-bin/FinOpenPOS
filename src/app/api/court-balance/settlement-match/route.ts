export const dynamic = "force-dynamic";
import { publicFailureMessage } from "@/lib/api-error";

import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/require-permission";
import { ClubContextError } from "@/lib/clubs/actor-club";
import {
  chargeKey,
  crossSettlements,
  type SettlementMarkInput,
} from "@/lib/finance/settlement-match";
import {
  loadDaySettlement,
  MATCH_SCRIPT,
  missingSettlementTable,
} from "@/lib/finance/load-day-settlement";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MARK_KINDS = new Set(["court_seat", "pack", "class_charge", "tournament_payment", "yield", "withdrawal", "ignored"]);

function failure(error: unknown) {
  if (error instanceof ClubContextError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  const message = error instanceof Error ? error.message : "Internal server error";
  const status = message === "Unauthorized" ? 401 : message === "Forbidden" ? 403 : 500;
  return NextResponse.json({ error: status >= 500 ? publicFailureMessage(error) : message }, { status });
}

export async function GET(request: Request) {
  try {
    const auth = await requirePermission("finance.manage", "read");
    if (!auth.ok) return auth.response;
    const date = new URL(request.url).searchParams.get("date") ?? "";
    if (!DATE.test(date)) return NextResponse.json({ error: "La fecha no es válida." }, { status: 400 });
    const day = await loadDaySettlement(auth.userId, date);
    if ("error" in day) return day.error;
    return NextResponse.json({
      timezone: day.timezone,
      methods: day.methods,
      paymentMethods: day.paymentMethods,
      manualExpenses: day.manualExpenses,
    });
  } catch (error) {
    return failure(error);
  }
}

export async function PUT(request: Request) {
  try {
    const auth = await requirePermission("finance.manage");
    if (!auth.ok) return auth.response;
    const body = (await request.json().catch(() => null)) as {
      date?: unknown;
      rowId?: unknown;
      mark?: { kind?: unknown; courtSlotId?: unknown; seatIndex?: unknown; packId?: unknown; classChargeId?: unknown; tournamentPaymentId?: unknown } | null;
    } | null;
    const date = String(body?.date ?? "");
    const rowId = Number(body?.rowId);
    if (!DATE.test(date) || !Number.isInteger(rowId) || rowId <= 0) {
      return NextResponse.json({ error: "Elegí el día y el movimiento." }, { status: 400 });
    }

    const day = await loadDaySettlement(auth.userId, date);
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
      courtSlotId: kind === "court_seat" ? Number(body.mark.courtSlotId) : null,
      seatIndex: kind === "court_seat" ? Number(body.mark.seatIndex) : null,
      packId: kind === "pack" ? Number(body.mark.packId) : null,
      orderId: null,
      classChargeId: kind === "class_charge" ? Number(body.mark.classChargeId) : null,
      tournamentPaymentId: kind === "tournament_payment" ? Number(body.mark.tournamentPaymentId) : null,
    };
    if (mark.kind !== "yield" && mark.kind !== "withdrawal" && mark.kind !== "ignored") {
      const preview = crossSettlements({
        paymentMethodIds: [movement.paymentMethodId],
        charges: day.charges,
        rows: day.movements,
        marks: day.marks.filter((item) => item.rowId !== rowId),
      });
      const line = preview[0]?.rows.find((row) => row.id === rowId);
      const key = chargeKey({ ...mark, kind: mark.kind });
      if (!line?.candidates.some((candidate) => candidate.key === key)) {
        return NextResponse.json({ error: "Ese cobro no coincide con el monto, o ya está marcado." }, { status: 400 });
      }
    }

    const saved = await day.service.from("mp_settlement_matches").upsert({
      club_id: day.clubId,
      settlement_row_id: rowId,
      kind: mark.kind,
      court_slot_id: mark.courtSlotId,
      seat_index: mark.seatIndex,
      pack_id: mark.packId,
      ...(mark.classChargeId != null ? { class_charge_id: mark.classChargeId } : {}),
      ...(mark.tournamentPaymentId != null ? { tournament_payment_id: mark.tournamentPaymentId } : {}),
      user_uid: auth.userId,
      updated_at: new Date().toISOString(),
    }, { onConflict: "settlement_row_id" });
    if (missingSettlementTable(saved.error, "mp_settlement_matches")) {
      return NextResponse.json({ error: `Falta aplicar ${MATCH_SCRIPT}` }, { status: 503 });
    }
    if (saved.error) return NextResponse.json({ error: publicFailureMessage(saved.error) }, { status: 500 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return failure(error);
  }
}
