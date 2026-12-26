export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { requirePlayerAdmin, adminDisabled } from "@/lib/player-accounts/require-admin";
import { getQrAdminState } from "@/lib/player-accounts/invitations";
import { playerApiError } from "@/lib/player-accounts/require-player";

export async function GET(_request: Request, { params }: { params: { id: string } }) {
  try {
    const access = await requirePlayerAdmin("read");
    if (!access.ok) return access.response;
    if (!access.club.flags.accounts) return adminDisabled();
    const state = await getQrAdminState(Number(params.id), access.clubId);
    return NextResponse.json({
      status: state.invitation.status,
      expiresAt: state.invitation.expires_at,
      confirmUntil: state.invitation.confirm_until,
      scannedAccount: state.scannedAccount,
    });
  } catch (error) {
    return playerApiError(error);
  }
}
