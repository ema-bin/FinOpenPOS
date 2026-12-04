export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
import { requirePlatformAdmin } from "@/lib/clubs/platform";
import { changeClubPlan, extendClubPlan, parseEntityId, parsePlanAssignment, parsePlanExtension } from "@/lib/clubs/platform-plan";
import { platformFailure } from "@/app/api/platform/failure";

type Params = { params: { id: string } };

export async function POST(request: Request, { params }: Params) {
  try {
    const { userId } = await requirePlatformAdmin();
    const clubId = parseEntityId(params.id);
    if (!clubId) return NextResponse.json({ error: "No se encontró el complejo" }, { status: 404 });
    const planCode = parsePlanAssignment(await request.json().catch(() => null));
    return NextResponse.json(await changeClubPlan(createServiceClient(), userId, clubId, planCode));
  } catch (error) {
    return platformFailure(error);
  }
}

export async function PATCH(request: Request, { params }: Params) {
  try {
    const { userId } = await requirePlatformAdmin();
    const clubId = parseEntityId(params.id);
    if (!clubId) return NextResponse.json({ error: "No se encontró el complejo" }, { status: 404 });
    const endsAt = parsePlanExtension(await request.json().catch(() => null));
    return NextResponse.json(await extendClubPlan(createServiceClient(), userId, clubId, endsAt));
  } catch (error) {
    return platformFailure(error);
  }
}
