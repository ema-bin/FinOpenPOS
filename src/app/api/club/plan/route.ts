export const dynamic = "force-dynamic";
import { publicFailureMessage } from "@/lib/api-error";

import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { allows } from "@/lib/auth/permissions";
import { loadRolePermissions } from "@/lib/auth/load-role-permissions";
import { clubIdForUser } from "@/lib/clubs/actor-club";
import { recordCommercialEvent } from "@/lib/clubs/commercial-events";
import { loadEffectivePlan, PlanAccessError, trialIndicatorLabel } from "@/lib/clubs/effective-plan";
import { loadPlanUsage, planLimitResponse, PLAN_LIMIT_KEYS } from "@/lib/clubs/plan-limits";
import { isOpenAccessRequest } from "@/lib/clubs/access-request";

const SCRIPT = "scripts/add-access-requests.sql";

function missingRequests(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return error.code === "42P01" || error.code === "PGRST205" || /access_requests/i.test(error.message ?? "");
}

export async function GET() {
  try {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const service = createServiceClient();
    const clubId = await clubIdForUser(service, user.id);
    const [plan, usage, club, permissions, openRequest] = await Promise.all([
      loadEffectivePlan(service, clubId),
      loadPlanUsage(service, clubId),
      service.from("clubs").select("name").eq("id", clubId).maybeSingle(),
      loadRolePermissions(supabase, user.id),
      service
        .from("access_requests")
        .select("id, user_id, intent, capability_key, courts_requested, limits_to_expand, features, comments, contact, status, created_at")
        .eq("club_id", clubId)
        .in("status", ["pending", "in_review", "contacted"])
        .maybeSingle(),
    ]);
    if (club.error) return NextResponse.json({ error: publicFailureMessage(club.error) }, { status: 500 });
    if (openRequest.error) {
      if (missingRequests(openRequest.error)) {
        return NextResponse.json({ error: `Falta aplicar ${SCRIPT}` }, { status: 503 });
      }
      return NextResponse.json({ error: publicFailureMessage(openRequest.error) }, { status: 500 });
    }

    let requester: { name: string; email: string } | null = null;
    const requestRow = openRequest.data;
    if (requestRow?.user_id) {
      const owner = await service.auth.admin.getUserById(String(requestRow.user_id));
      const account = owner.data.user;
      if (!owner.error && account) {
        requester = {
          name: String(account.user_metadata?.full_name ?? account.email ?? ""),
          email: account.email ?? "",
        };
      }
    }

    const capabilities = plan.assigned
      ? plan.capabilities.map((item) => ({
          key: item.key,
          kind: item.kind,
          label: item.label,
          enabled: item.enabled,
          limit: item.limit,
          source: item.source,
          usage: (PLAN_LIMIT_KEYS as readonly string[]).includes(item.key) ? usage[item.key as keyof typeof usage] : null,
        }))
      : [];

    const body = {
      clubName: String(club.data?.name ?? ""),
      assigned: plan.assigned,
      plan: plan.assigned
        ? {
            name: plan.plan.name,
            code: plan.plan.code,
            kind: plan.plan.kind,
            status: plan.status,
            startsAt: plan.startsAt,
            endsAt: plan.endsAt,
            daysRemaining: plan.daysRemaining,
          }
        : null,
      trialLabel: trialIndicatorLabel(plan),
      capabilities,
      canRequest: allows(permissions, "plan.request", "write"),
      viewer: {
        name: String(user.user_metadata?.full_name ?? user.email ?? ""),
        email: user.email ?? "",
      },
      request: requestRow && isOpenAccessRequest(String(requestRow.status))
        ? {
            id: Number(requestRow.id),
            status: String(requestRow.status),
            courtsRequested: requestRow.courts_requested == null ? null : Number(requestRow.courts_requested),
            limitsToExpand: requestRow.limits_to_expand,
            features: requestRow.features,
            comments: requestRow.comments,
            contact: requestRow.contact,
            capabilityKey: requestRow.capability_key == null ? null : String(requestRow.capability_key),
            createdAt: requestRow.created_at,
            requesterName: requester?.name ?? "",
            requesterEmail: requester?.email ?? "",
          }
        : null,
    };
    await recordCommercialEvent(service, {
      type: "plan_viewed",
      clubId,
      actorId: user.id,
      payload: plan.assigned ? { code: plan.plan.code, kind: plan.plan.kind } : {},
    });
    return NextResponse.json(body);
  } catch (error) {
    return planLimitResponse(error) ?? NextResponse.json(
      { error: error instanceof PlanAccessError ? error.message : publicFailureMessage(error) },
      { status: error instanceof PlanAccessError ? error.status : 500 },
    );
  }
}
