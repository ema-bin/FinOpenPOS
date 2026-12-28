export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { requirePlayerAdmin, adminDisabled } from "@/lib/player-accounts/require-admin";
import { clubPlayerAudit } from "@/lib/player-accounts/admin";
import { playerApiError } from "@/lib/player-accounts/require-player";

export async function GET() {
  try {
    const access = await requirePlayerAdmin("read");
    if (!access.ok) return access.response;
    if (!access.club.flags.accounts) return adminDisabled();
    return NextResponse.json({ events: await clubPlayerAudit(access.clubId) });
  } catch (error) {
    return playerApiError(error);
  }
}
