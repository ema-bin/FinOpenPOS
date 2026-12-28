export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { requirePlayerAdmin, adminDisabled } from "@/lib/player-accounts/require-admin";
import { clubPlayerAudit } from "@/lib/player-accounts/admin";
import { playerApiError } from "@/lib/player-accounts/require-player";

export async function GET(request: Request) {
  try {
    const access = await requirePlayerAdmin("read");
    if (!access.ok) return access.response;
    if (!access.club.flags.accounts) return adminDisabled();
    const rawPlayerId = new URL(request.url).searchParams.get("playerId");
    const parsedPlayerId = rawPlayerId ? Number(rawPlayerId) : null;
    const playerId = parsedPlayerId != null && Number.isInteger(parsedPlayerId) && parsedPlayerId > 0 ? parsedPlayerId : null;
    return NextResponse.json({ events: await clubPlayerAudit(access.clubId, 80, playerId) });
  } catch (error) {
    return playerApiError(error);
  }
}
