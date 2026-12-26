export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { requirePlayerSession, playerApiError } from "@/lib/player-accounts/require-player";
import { listOwnRequests } from "@/lib/player-accounts/profile";

export async function GET() {
  try {
    const session = await requirePlayerSession();
    if (!session.ok) return session.response;
    return NextResponse.json({ requests: await listOwnRequests(session.user.id) });
  } catch (error) {
    return playerApiError(error);
  }
}
