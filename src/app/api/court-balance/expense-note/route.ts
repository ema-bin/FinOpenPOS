export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/require-permission";
import { ClubContextError, clubIdForUser } from "@/lib/clubs/actor-club";
import { createServiceClient } from "@/lib/supabase/service";

const SCRIPT = "scripts/add-mp-expense-description.sql";

function missingDescription(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return error.code === "42703" || error.code === "PGRST204" || /description/i.test(error.message ?? "");
}

export async function PATCH(request: Request) {
  try {
    const auth = await requirePermission("finance.manage");
    if (!auth.ok) return auth.response;

    const body = (await request.json().catch(() => null)) as {
      rowId?: unknown;
      description?: unknown;
    } | null;
    const rowId = Number(body?.rowId);
    if (!Number.isInteger(rowId) || rowId <= 0) {
      return NextResponse.json({ error: "Movimiento inválido." }, { status: 400 });
    }
    const raw = typeof body?.description === "string" ? body.description.trim() : "";
    if (raw.length > 300) {
      return NextResponse.json({ error: "La descripción es demasiado larga (máx. 300 caracteres)." }, { status: 400 });
    }
    const description = raw || null;

    const service = createServiceClient();
    const clubId = await clubIdForUser(service, auth.userId);
    const { data, error } = await service
      .from("mp_settlement_rows")
      .update({ description })
      .eq("id", rowId)
      .eq("club_id", clubId)
      .select("id, description")
      .maybeSingle();

    if (missingDescription(error)) {
      return NextResponse.json({ error: `Falta aplicar ${SCRIPT}` }, { status: 503 });
    }
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!data) return NextResponse.json({ error: "No se encontró el movimiento." }, { status: 404 });
    return NextResponse.json({ id: Number(data.id), description: data.description ?? null });
  } catch (error) {
    if (error instanceof ClubContextError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    const message = error instanceof Error ? error.message : "Internal server error";
    const status = message === "Unauthorized" ? 401 : message === "Forbidden" ? 403 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
