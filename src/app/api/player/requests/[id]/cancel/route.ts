export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { requirePlayerSession, playerApiError } from "@/lib/player-accounts/require-player";
import { cancelOwnRequest } from "@/lib/player-accounts/links";

export async function POST(_request: Request, { params }: { params: { id: string } }) {
  try {
    const session = await requirePlayerSession();
    if (!session.ok) return session.response;
    await cancelOwnRequest(session.user.id, Number(params.id));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return playerApiError(error);
  }
}
