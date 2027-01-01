export const dynamic = "force-dynamic";
import { publicFailureMessage } from "@/lib/api-error";

import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/require-permission";
import { ClubContextError, clubIdForUser } from "@/lib/clubs/actor-club";
import { createServiceClient } from "@/lib/supabase/service";

const DESC_SCRIPT = "scripts/add-mp-expense-description.sql";
const EXPENSES_SCRIPT = "scripts/add-court-expenses.sql";

function missingColumn(error: { code?: string; message?: string } | null, column: string): boolean {
  if (!error) return false;
  return error.code === "42703" || error.code === "PGRST204" || new RegExp(column, "i").test(error.message ?? "");
}

export async function PATCH(request: Request) {
  try {
    const closure = await requirePermission("closures.daily");
    const auth = closure.ok || closure.response.status === 401
      ? closure
      : await requirePermission("finance.manage");
    if (!auth.ok) return auth.response;

    const body = (await request.json().catch(() => null)) as {
      rowId?: unknown;
      description?: unknown;
      expenseCategory?: unknown;
      linkedPaymentMethodId?: unknown;
    } | null;
    const rowId = Number(body?.rowId);
    if (!Number.isInteger(rowId) || rowId <= 0) {
      return NextResponse.json({ error: "Movimiento inválido." }, { status: 400 });
    }

    const patch: Record<string, unknown> = {};

    if (body && "description" in body) {
      const raw = typeof body.description === "string" ? body.description.trim() : "";
      if (raw.length > 300) {
        return NextResponse.json({ error: "La descripción es demasiado larga (máx. 300 caracteres)." }, { status: 400 });
      }
      patch.description = raw || null;
    }

    if (body && "expenseCategory" in body) {
      const cat = body.expenseCategory;
      if (cat !== "expense" && cat !== "withdrawal") {
        return NextResponse.json({ error: "Tipo inválido. Elegí gasto o retiro." }, { status: 400 });
      }
      patch.expense_category = cat;
    }

    const service = createServiceClient();
    const clubId = await clubIdForUser(service, auth.userId);

    if (body && "linkedPaymentMethodId" in body) {
      if (body.linkedPaymentMethodId == null || body.linkedPaymentMethodId === "") {
        patch.linked_payment_method_id = null;
      } else {
        const pmId = Number(body.linkedPaymentMethodId);
        if (!Number.isInteger(pmId) || pmId <= 0) {
          return NextResponse.json({ error: "Medio de pago inválido." }, { status: 400 });
        }
        const { data: pm, error: pmErr } = await service
          .from("payment_methods")
          .select("id")
          .eq("id", pmId)
          .eq("club_id", clubId)
          .maybeSingle();
        if (pmErr) return NextResponse.json({ error: publicFailureMessage(pmErr) }, { status: 500 });
        if (!pm) return NextResponse.json({ error: "Ese medio de pago no pertenece al club." }, { status: 400 });
        patch.linked_payment_method_id = pmId;
      }
    }

    if (Object.keys(patch).length === 0) {
      return NextResponse.json({ error: "No hay cambios para guardar." }, { status: 400 });
    }

    const { data, error } = await service
      .from("mp_settlement_rows")
      .update(patch)
      .eq("id", rowId)
      .eq("club_id", clubId)
      .select("*")
      .maybeSingle();

    if (missingColumn(error, "expense_category|linked_payment_method_id")) {
      return NextResponse.json({ error: `Falta aplicar ${EXPENSES_SCRIPT}` }, { status: 503 });
    }
    if (missingColumn(error, "description")) {
      return NextResponse.json({ error: `Falta aplicar ${DESC_SCRIPT}` }, { status: 503 });
    }
    if (error) return NextResponse.json({ error: publicFailureMessage(error) }, { status: 500 });
    if (!data) return NextResponse.json({ error: "No se encontró el movimiento." }, { status: 404 });

    return NextResponse.json({
      id: Number(data.id),
      description: data.description ?? null,
      expenseCategory: data.expense_category === "withdrawal" ? "withdrawal" : "expense",
      linkedPaymentMethodId: data.linked_payment_method_id == null ? null : Number(data.linked_payment_method_id),
    });
  } catch (error) {
    if (error instanceof ClubContextError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    const message = error instanceof Error ? error.message : "Internal server error";
    const status = message === "Unauthorized" ? 401 : message === "Forbidden" ? 403 : 500;
    return NextResponse.json({ error: status >= 500 ? publicFailureMessage(error) : message }, { status });
  }
}
