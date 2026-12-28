export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { requirePlayerSession, playerApiError } from "@/lib/player-accounts/require-player";
import { listPlayerClubSummaries } from "@/lib/player-accounts/club-summary";

export async function GET() {
  try {
    const session = await requirePlayerSession();
    if (!session.ok) return session.response;
    return NextResponse.json(
      { summaries: await listPlayerClubSummaries(session.user.id) },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (error) {
    return playerApiError(error);
  }
}
