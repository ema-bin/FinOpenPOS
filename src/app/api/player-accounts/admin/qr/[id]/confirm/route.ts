export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { requirePlayerAdmin, adminDisabled } from "@/lib/player-accounts/require-admin";
import { confirmQr } from "@/lib/player-accounts/invitations";
import { playerApiError } from "@/lib/player-accounts/require-player";

export async function POST(_request: Request, { params }: { params: { id: string } }) {
  try {
    const access = await requirePlayerAdmin("write");
    if (!access.ok) return access.response;
    if (!access.club.flags.accounts) return adminDisabled();
    const link = await confirmQr({ invitationId: Number(params.id), clubId: access.clubId, adminId: access.userId });
    return NextResponse.json({ ok: true, linkId: link.id });
  } catch (error) {
    return playerApiError(error);
  }
}
