export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { requirePlayerAdmin, adminDisabled } from "@/lib/player-accounts/require-admin";
import { createInvitation } from "@/lib/player-accounts/invitations";
import { playerApiError } from "@/lib/player-accounts/require-player";

export async function POST(request: Request) {
  try {
    const access = await requirePlayerAdmin("write");
    if (!access.ok) return access.response;
    if (!access.club.flags.accounts) return adminDisabled();
    const body = (await request.json().catch(() => ({}))) as { playerId?: number; kind?: string };
    const kind = body.kind === "IN_PERSON_QR" ? "IN_PERSON_QR" : "INVITATION_LINK";
    const created = await createInvitation({
      clubId: access.clubId,
      playerId: Number(body.playerId),
      adminId: access.userId,
      kind,
    });
    return NextResponse.json({
      invitationId: created.invitation.id,
      url: created.url,
      expiresAt: created.expiresAt,
      playerName: created.playerName,
      clubName: created.clubName,
      kind,
    });
  } catch (error) {
    return playerApiError(error);
  }
}
