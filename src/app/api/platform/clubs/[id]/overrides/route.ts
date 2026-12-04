export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
import { requirePlatformAdmin } from "@/lib/clubs/platform";
import { clearCapabilityOverride, parseCapabilityOverride, parseEntityId, setCapabilityOverride } from "@/lib/clubs/platform-plan";
import { platformFailure } from "@/app/api/platform/failure";

type Params = { params: { id: string } };

export async function POST(request: Request, { params }: Params) {
  try {
    const { userId } = await requirePlatformAdmin();
    const clubId = parseEntityId(params.id);
    if (!clubId) return NextResponse.json({ error: "No se encontró el complejo" }, { status: 404 });
    const input = parseCapabilityOverride(await request.json().catch(() => null));
    return NextResponse.json(await setCapabilityOverride(createServiceClient(), userId, clubId, input));
  } catch (error) {
    return platformFailure(error);
  }
}

export async function DELETE(request: Request, { params }: Params) {
  try {
    const { userId } = await requirePlatformAdmin();
    const clubId = parseEntityId(params.id);
    if (!clubId) return NextResponse.json({ error: "No se encontró el complejo" }, { status: 404 });
    const key = new URL(request.url).searchParams.get("key") ?? "";
    if (!/^[a-z][a-z0-9_]{0,60}$/.test(key)) {
      return NextResponse.json({ error: "La capacidad no es válida" }, { status: 400 });
    }
    await clearCapabilityOverride(createServiceClient(), userId, clubId, key);
    return NextResponse.json({ cleared: true });
  } catch (error) {
    return platformFailure(error);
  }
}
