export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
import { requirePlatformAdmin } from "@/lib/clubs/platform";
import { listAccessRequests } from "@/lib/clubs/platform-plan";
import { platformFailure } from "@/app/api/platform/failure";

export async function GET() {
  try {
    await requirePlatformAdmin();
    return NextResponse.json(await listAccessRequests(createServiceClient()));
  } catch (error) {
    return platformFailure(error);
  }
}
