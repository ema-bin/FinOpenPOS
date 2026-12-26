export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { requirePlayerAdmin, adminDisabled } from "@/lib/player-accounts/require-admin";
import { adminRequestInbox, searchClubPlayers } from "@/lib/player-accounts/admin";
import { playerApiError } from "@/lib/player-accounts/require-player";

export async function GET(request: Request) {
  try {
    const access = await requirePlayerAdmin("read");
    if (!access.ok) return access.response;
    if (!access.club.flags.accounts) return adminDisabled();
    const query = new URL(request.url).searchParams.get("q");
    if (query) return NextResponse.json({ players: await searchClubPlayers(access.clubId, query) });
    return NextResponse.json({ requests: await adminRequestInbox(access.clubId) });
  } catch (error) {
    return playerApiError(error);
  }
}
