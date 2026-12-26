export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { requirePlayerSession, playerApiError } from "@/lib/player-accounts/require-player";
import { listLinkedClubs } from "@/lib/player-accounts/profile";

export async function GET() {
  try {
    const session = await requirePlayerSession();
    if (!session.ok) return session.response;
    return NextResponse.json({ clubs: await listLinkedClubs(session.user.id) });
  } catch (error) {
    return playerApiError(error);
  }
}
