export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { requirePlayerAdmin, adminDisabled } from "@/lib/player-accounts/require-admin";
import { revokeLink } from "@/lib/player-accounts/links";
import { playerApiError } from "@/lib/player-accounts/require-player";

export async function POST(request: Request, { params }: { params: { id: string } }) {
  try {
    const access = await requirePlayerAdmin("write");
    if (!access.ok) return access.response;
    if (!access.club.flags.accounts) return adminDisabled();
    const body = (await request.json().catch(() => ({}))) as { reason?: string; suspend?: boolean };
    await revokeLink({
      linkId: Number(params.id),
      clubId: access.clubId,
      adminId: access.userId,
      reason: String(body.reason ?? ""),
      suspend: Boolean(body.suspend),
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return playerApiError(error);
  }
}
