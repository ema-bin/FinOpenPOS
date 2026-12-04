export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
import { requirePlatformAdmin } from "@/lib/clubs/platform";
import { loadAccessRequestDetail, parseEntityId, parseRequestReview, reviewAccessRequest } from "@/lib/clubs/platform-plan";
import { platformFailure } from "@/app/api/platform/failure";

type Params = { params: { id: string } };

export async function GET(_request: Request, { params }: Params) {
  try {
    await requirePlatformAdmin();
    const id = parseEntityId(params.id);
    if (!id) return NextResponse.json({ error: "No se encontró la solicitud" }, { status: 404 });
    return NextResponse.json(await loadAccessRequestDetail(createServiceClient(), id));
  } catch (error) {
    return platformFailure(error);
  }
}

export async function PATCH(request: Request, { params }: Params) {
  try {
    const { userId } = await requirePlatformAdmin();
    const id = parseEntityId(params.id);
    if (!id) return NextResponse.json({ error: "No se encontró la solicitud" }, { status: 404 });
    const input = parseRequestReview(await request.json().catch(() => null));
    const result = await reviewAccessRequest(createServiceClient(), userId, id, input);
    return NextResponse.json(result);
  } catch (error) {
    return platformFailure(error);
  }
}
