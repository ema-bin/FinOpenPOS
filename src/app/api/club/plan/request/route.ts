export const dynamic = "force-dynamic";
import { publicFailureMessage } from "@/lib/api-error";

import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/require-permission";
import { createServiceClient } from "@/lib/supabase/service";
import { clubIdForUser } from "@/lib/clubs/actor-club";
import { parseAccessRequest } from "@/lib/clubs/access-request";
import { recordCommercialEvent } from "@/lib/clubs/commercial-events";
import { planLimitResponse } from "@/lib/clubs/plan-limits";

const SCRIPT = "scripts/add-access-requests.sql";

function missingRequests(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return error.code === "42P01" || error.code === "PGRST205" || /access_requests/i.test(error.message ?? "");
}

function duplicateOpen(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return error.code === "23505" || /access_requests_one_open|duplicate key/i.test(error.message ?? "");
}

export async function POST(request: Request) {
  try {
    const auth = await requirePermission("plan.request");
    if (!auth.ok) return auth.response;
    const parsed = parseAccessRequest(await request.json().catch(() => null));
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

    const service = createServiceClient();
    const clubId = await clubIdForUser(service, auth.userId);
    const capabilityKey = parsed.value.capabilityKey;
    const { data, error } = await service
      .from("access_requests")
      .insert({
        club_id: clubId,
        user_id: auth.userId,
        intent: capabilityKey ? "expansion" : "full_access",
        capability_key: capabilityKey,
        courts_requested: parsed.value.courtsRequested,
        limits_to_expand: parsed.value.limitsToExpand,
        features: parsed.value.features,
        comments: parsed.value.comments,
        contact: parsed.value.contact,
        status: "pending",
      })
      .select("id, status")
      .single();
    if (missingRequests(error)) return NextResponse.json({ error: `Falta aplicar ${SCRIPT}` }, { status: 503 });
    if (duplicateOpen(error)) {
      return NextResponse.json({ error: "Ya hay una solicitud abierta." }, { status: 409 });
    }
    if (error) return NextResponse.json({ error: publicFailureMessage(error) }, { status: 500 });
    try {
      await recordCommercialEvent(service, {
        type: capabilityKey ? "expansion_requested" : "full_access_requested",
        clubId,
        actorId: auth.userId,
        payload: capabilityKey
          ? { requestId: Number(data.id), capabilityKey }
          : { requestId: Number(data.id) },
      });
    } catch (eventError) {
      await service.from("access_requests").delete().eq("id", data.id);
      throw eventError;
    }
    return NextResponse.json({ id: Number(data.id), status: data.status }, { status: 201 });
  } catch (error) {
    return planLimitResponse(error) ?? NextResponse.json(
      { error: publicFailureMessage(error) },
      { status: 500 },
    );
  }
}

export async function DELETE() {
  try {
    const auth = await requirePermission("plan.request");
    if (!auth.ok) return auth.response;
    const service = createServiceClient();
    const clubId = await clubIdForUser(service, auth.userId);
    const { data, error } = await service
      .from("access_requests")
      .update({ status: "cancelled", updated_at: new Date().toISOString() })
      .eq("club_id", clubId)
      .eq("status", "pending")
      .select("id");
    if (missingRequests(error)) return NextResponse.json({ error: `Falta aplicar ${SCRIPT}` }, { status: 503 });
    if (error) return NextResponse.json({ error: publicFailureMessage(error) }, { status: 500 });
    if (!data || data.length === 0) {
      return NextResponse.json({ error: "Solo se puede cancelar una solicitud pendiente." }, { status: 409 });
    }
    return NextResponse.json({ cancelled: true });
  } catch (error) {
    return planLimitResponse(error) ?? NextResponse.json(
      { error: publicFailureMessage(error) },
      { status: 500 },
    );
  }
}
