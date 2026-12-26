export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { requirePlayerAdmin, adminDisabled } from "@/lib/player-accounts/require-admin";
import { resolveLinkRequest } from "@/lib/player-accounts/links";
import { playerApiError } from "@/lib/player-accounts/require-player";

export async function POST(request: Request, { params }: { params: { id: string } }) {
  try {
    const access = await requirePlayerAdmin("write");
    if (!access.ok) return access.response;
    if (!access.club.flags.accounts) return adminDisabled();
    const body = (await request.json().catch(() => ({}))) as { reason?: string };
    await resolveLinkRequest({
      requestId: Number(params.id),
      clubId: access.clubId,
      adminId: access.userId,
      status: "REJECTED",
      reason: String(body.reason ?? "Revisión administrativa"),
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return playerApiError(error);
  }
}
