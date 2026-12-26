export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { requirePlayerAdmin } from "@/lib/player-accounts/require-admin";
import { clubAccountOverview } from "@/lib/player-accounts/admin";
import { playerApiError } from "@/lib/player-accounts/require-player";

export async function GET() {
  try {
    const access = await requirePlayerAdmin("read");
    if (!access.ok) return access.response;
    if (!access.club.flags.accounts) {
      return NextResponse.json({ enabled: false, pendingCount: 0, players: {} });
    }
    const overview = await clubAccountOverview(access.clubId);
    return NextResponse.json({ enabled: true, flags: access.club.flags, ...overview });
  } catch (error) {
    return playerApiError(error);
  }
}
