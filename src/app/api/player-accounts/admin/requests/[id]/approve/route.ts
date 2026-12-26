export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { requirePlayerAdmin, adminDisabled } from "@/lib/player-accounts/require-admin";
import { approveLinkRequest } from "@/lib/player-accounts/links";
import { playerApiError } from "@/lib/player-accounts/require-player";

export async function POST(request: Request, { params }: { params: { id: string } }) {
  try {
    const access = await requirePlayerAdmin("write");
    if (!access.ok) return access.response;
    if (!access.club.flags.accounts) return adminDisabled();
    const body = (await request.json().catch(() => ({}))) as { playerId?: number };
    const playerId = Number(body.playerId);
    if (!Number.isInteger(playerId) || playerId <= 0) {
      return NextResponse.json({ error: "Elegí una ficha existente para vincular." }, { status: 400 });
    }
    const link = await approveLinkRequest({
      requestId: Number(params.id),
      clubId: access.clubId,
      adminId: access.userId,
      playerId,
    });
    return NextResponse.json({ ok: true, linkId: link.id });
  } catch (error) {
    return playerApiError(error);
  }
}
