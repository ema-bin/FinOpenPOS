export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
import { requirePlatformMember } from "@/lib/clubs/platform";
import { platformFailure } from "@/app/api/platform/failure";
import { listConversations } from "@/lib/whatsapp-cloud/conversation/admin";
import { whatsappConversationsMode } from "@/lib/whatsapp-cloud/config";

export async function GET(request: Request) {
  try {
    await requirePlatformMember();
    const query = new URL(request.url).searchParams.get("q");
    return NextResponse.json({
      mode: whatsappConversationsMode(),
      conversations: await listConversations(createServiceClient(), { query }),
    });
  } catch (error) {
    return platformFailure(error);
  }
}
