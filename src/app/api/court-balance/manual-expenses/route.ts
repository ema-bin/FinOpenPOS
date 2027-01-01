export const dynamic = "force-dynamic";
import { publicFailureMessage } from "@/lib/api-error";

import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/require-permission";
import { ClubContextError, clubIdForUser } from "@/lib/clubs/actor-club";
import { createServiceClient } from "@/lib/supabase/service";

const SCRIPT = "scripts/add-court-expenses.sql";
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function missingTable(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return error.code === "42P01" || error.code === "PGRST205" || /court_manual_expenses/i.test(error.message ?? "");
}

function failure(error: unknown) {
  if (error instanceof ClubContextError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  const message = error instanceof Error ? error.message : "Internal server error";
  const status = message === "Unauthorized" ? 401 : message === "Forbidden" ? 403 : 500;
  return NextResponse.json({ error: status >= 500 ? publicFailureMessage(error) : message }, { status });
}

function parseAmountCents(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    const cents = Math.round(value * 100);
    return cents > 0 ? cents : null;
  }
  if (typeof value === "string") {
    const normalized = value.trim().replace(",", ".");
    if (!normalized) return null;
    const num = Number(normalized);
    if (!Number.isFinite(num)) return null;
    const cents = Math.round(num * 100);
    return cents > 0 ? cents : null;
  }
  return null;
}

export async function POST(request: Request) {
  try {
    const auth = await requirePermission("finance.manage");
    if (!auth.ok) return auth.response;

    const body = (await request.json().catch(() => null)) as {
      expenseDate?: unknown;
      paymentMethodId?: unknown;
      category?: unknown;
      amountPesos?: unknown;
      description?: unknown;
    } | null;

    const expenseDate = String(body?.expenseDate ?? "");
    if (!DATE_RE.test(expenseDate)) {
      return NextResponse.json({ error: "Elegí una fecha válida." }, { status: 400 });
    }
    const paymentMethodId = Number(body?.paymentMethodId);
    if (!Number.isInteger(paymentMethodId) || paymentMethodId <= 0) {
      return NextResponse.json({ error: "Elegí un medio de pago." }, { status: 400 });
    }
    const category = body?.category === "withdrawal" ? "withdrawal" : "expense";
    const amountCents = parseAmountCents(body?.amountPesos);
    if (amountCents == null) {
      return NextResponse.json({ error: "Ingresá un monto mayor a cero." }, { status: 400 });
    }
    const rawDesc = typeof body?.description === "string" ? body.description.trim() : "";
    if (rawDesc.length > 300) {
      return NextResponse.json({ error: "La descripción es demasiado larga (máx. 300 caracteres)." }, { status: 400 });
    }

    const service = createServiceClient();
    const clubId = await clubIdForUser(service, auth.userId);

    const { data: pm, error: pmErr } = await service
      .from("payment_methods")
      .select("id")
      .eq("id", paymentMethodId)
      .eq("club_id", clubId)
      .maybeSingle();
    if (pmErr) return NextResponse.json({ error: publicFailureMessage(pmErr) }, { status: 500 });
    if (!pm) return NextResponse.json({ error: "Ese medio de pago no pertenece al club." }, { status: 400 });

    const { data, error } = await service
      .from("court_manual_expenses")
      .insert({
        club_id: clubId,
        expense_date: expenseDate,
        payment_method_id: paymentMethodId,
        category,
        amount_cents: amountCents,
        description: rawDesc || null,
        created_by: auth.userId,
      })
      .select("id, expense_date, payment_method_id, category, amount_cents, description")
      .single();

    if (missingTable(error)) {
      return NextResponse.json({ error: `Falta aplicar ${SCRIPT}` }, { status: 503 });
    }
    if (error) return NextResponse.json({ error: publicFailureMessage(error) }, { status: 500 });

    return NextResponse.json({
      id: Number(data.id),
      expenseDate: String(data.expense_date),
      paymentMethodId: Number(data.payment_method_id),
      category: data.category === "withdrawal" ? "withdrawal" : "expense",
      amountCents: -Number(data.amount_cents),
      description: data.description ?? null,
    }, { status: 201 });
  } catch (error) {
    return failure(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requirePermission("finance.manage");
    if (!auth.ok) return auth.response;

    const body = (await request.json().catch(() => null)) as {
      id?: unknown;
      expenseDate?: unknown;
      paymentMethodId?: unknown;
      category?: unknown;
      amountPesos?: unknown;
      description?: unknown;
    } | null;

    const id = Number(body?.id);
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: "Gasto inválido." }, { status: 400 });
    }

    const service = createServiceClient();
    const clubId = await clubIdForUser(service, auth.userId);
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };

    if (body && "expenseDate" in body) {
      const expenseDate = String(body.expenseDate ?? "");
      if (!DATE_RE.test(expenseDate)) {
        return NextResponse.json({ error: "Elegí una fecha válida." }, { status: 400 });
      }
      patch.expense_date = expenseDate;
    }

    if (body && "paymentMethodId" in body) {
      const paymentMethodId = Number(body.paymentMethodId);
      if (!Number.isInteger(paymentMethodId) || paymentMethodId <= 0) {
        return NextResponse.json({ error: "Elegí un medio de pago." }, { status: 400 });
      }
      const { data: pm, error: pmErr } = await service
        .from("payment_methods")
        .select("id")
        .eq("id", paymentMethodId)
        .eq("club_id", clubId)
        .maybeSingle();
      if (pmErr) return NextResponse.json({ error: publicFailureMessage(pmErr) }, { status: 500 });
      if (!pm) return NextResponse.json({ error: "Ese medio de pago no pertenece al club." }, { status: 400 });
      patch.payment_method_id = paymentMethodId;
    }

    if (body && "category" in body) {
      if (body.category !== "expense" && body.category !== "withdrawal") {
        return NextResponse.json({ error: "Tipo inválido." }, { status: 400 });
      }
      patch.category = body.category;
    }

    if (body && "amountPesos" in body) {
      const amountCents = parseAmountCents(body.amountPesos);
      if (amountCents == null) {
        return NextResponse.json({ error: "Ingresá un monto mayor a cero." }, { status: 400 });
      }
      patch.amount_cents = amountCents;
    }

    if (body && "description" in body) {
      const rawDesc = typeof body.description === "string" ? body.description.trim() : "";
      if (rawDesc.length > 300) {
        return NextResponse.json({ error: "La descripción es demasiado larga (máx. 300 caracteres)." }, { status: 400 });
      }
      patch.description = rawDesc || null;
    }

    const { data, error } = await service
      .from("court_manual_expenses")
      .update(patch)
      .eq("id", id)
      .eq("club_id", clubId)
      .select("id, expense_date, payment_method_id, category, amount_cents, description")
      .maybeSingle();

    if (missingTable(error)) {
      return NextResponse.json({ error: `Falta aplicar ${SCRIPT}` }, { status: 503 });
    }
    if (error) return NextResponse.json({ error: publicFailureMessage(error) }, { status: 500 });
    if (!data) return NextResponse.json({ error: "No se encontró el gasto." }, { status: 404 });

    return NextResponse.json({
      id: Number(data.id),
      expenseDate: String(data.expense_date),
      paymentMethodId: Number(data.payment_method_id),
      category: data.category === "withdrawal" ? "withdrawal" : "expense",
      amountCents: -Number(data.amount_cents),
      description: data.description ?? null,
    });
  } catch (error) {
    return failure(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await requirePermission("finance.manage");
    if (!auth.ok) return auth.response;

    const idParam = new URL(request.url).searchParams.get("id");
    const id = Number(idParam);
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: "Gasto inválido." }, { status: 400 });
    }

    const service = createServiceClient();
    const clubId = await clubIdForUser(service, auth.userId);
    const { error } = await service
      .from("court_manual_expenses")
      .delete()
      .eq("id", id)
      .eq("club_id", clubId);

    if (missingTable(error)) {
      return NextResponse.json({ error: `Falta aplicar ${SCRIPT}` }, { status: 503 });
    }
    if (error) return NextResponse.json({ error: publicFailureMessage(error) }, { status: 500 });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return failure(error);
  }
}
