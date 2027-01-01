export const dynamic = "force-dynamic";
import { publicFailureMessage } from "@/lib/api-error";

import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/require-permission";
import { createServiceClient } from "@/lib/supabase/service";
import { ClubContextError, clubIdForUser } from "@/lib/clubs/actor-club";
import { CLASSES_TOURNAMENTS_SCRIPT, missingSchema } from "@/lib/finance/class-tournament-charges";
import { isCourtPaymentScope } from "@/lib/finance/payment-credentials";

function missingMercadoPagoColumn(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return error.code === "42703" || error.code === "PGRST204" || /is_mercadopago/i.test(error.message ?? "");
}

/** Indica en qué cuenta de Mercado Pago entra un medio de clases o torneos. null lo desvincula. */
async function linkAccount(userId: string, id: number, raw: unknown) {
  const accountId = raw === null ? null : Number(raw);
  if (accountId !== null && (!Number.isInteger(accountId) || accountId <= 0)) {
    return NextResponse.json({ error: "Cuenta inválida" }, { status: 400 });
  }
  const service = createServiceClient();
  const clubId = await clubIdForUser(service, userId);
  if (accountId !== null) {
    const account = await service
      .from("payment_methods")
      .select("scope, is_mercadopago")
      .eq("id", accountId)
      .eq("club_id", clubId)
      .maybeSingle();
    if (account.error) return NextResponse.json({ error: publicFailureMessage(account.error) }, { status: 500 });
    if (!account.data || !isCourtPaymentScope(String(account.data.scope))) {
      return NextResponse.json({ error: "Elegí un medio de Canchas" }, { status: 400 });
    }
  }
  const { data, error } = await service
    .from("payment_methods")
    .update({ settlement_method_id: accountId })
    .eq("id", id)
    .eq("club_id", clubId)
    .in("scope", ["CLASSES", "TOURNAMENT"])
    .select("id, settlement_method_id")
    .maybeSingle();
  if (missingSchema(error)) {
    return NextResponse.json({ error: `Falta aplicar ${CLASSES_TOURNAMENTS_SCRIPT}` }, { status: 503 });
  }
  if (error) return NextResponse.json({ error: publicFailureMessage(error) }, { status: 500 });
  if (!data) return NextResponse.json({ error: "No se encontró el medio" }, { status: 404 });
  return NextResponse.json(data);
}

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  try {
    const auth = await requirePermission("users.manage");
    if (!auth.ok) return auth.response;
    const id = Number(params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: "Medio inválido" }, { status: 400 });
    }
    const body = (await request.json().catch(() => null)) as {
      is_active?: unknown;
      is_mercadopago?: unknown;
      settlement_method_id?: unknown;
    } | null;
    if (body?.settlement_method_id !== undefined) return await linkAccount(auth.userId, id, body.settlement_method_id);
    const updates: { is_active?: boolean; is_mercadopago?: boolean } = {};
    if (typeof body?.is_active === "boolean") updates.is_active = body.is_active;
    if (typeof body?.is_mercadopago === "boolean") updates.is_mercadopago = body.is_mercadopago;
    if (updates.is_active === undefined && updates.is_mercadopago === undefined) {
      return NextResponse.json({ error: "Nada para actualizar" }, { status: 400 });
    }

    const service = createServiceClient();
    const clubId = await clubIdForUser(service, auth.userId);
    const select = updates.is_mercadopago === undefined
      ? "id, name, scope, is_active"
      : "id, name, scope, is_active, is_mercadopago";
    const { data, error } = await service
      .from("payment_methods")
      .update(updates)
      .eq("id", id)
      .eq("club_id", clubId)
      .select(select)
      .maybeSingle();
    if (missingMercadoPagoColumn(error)) {
      return NextResponse.json(
        { error: "Falta aplicar scripts/add-payment-method-mercadopago.sql" },
        { status: 503 },
      );
    }
    if (error) return NextResponse.json({ error: publicFailureMessage(error) }, { status: 500 });
    if (!data) return NextResponse.json({ error: "No se encontró el medio" }, { status: 404 });
    return NextResponse.json(data);
  } catch (error) {
    if (error instanceof ClubContextError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    const message = error instanceof Error ? error.message : "Internal server error";
    const status = message === "Unauthorized" ? 401 : message === "Forbidden" ? 403 : 500;
    return NextResponse.json({ error: status >= 500 ? publicFailureMessage(error) : message }, { status });
  }
}
