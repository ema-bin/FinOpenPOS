export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { requirePlayerSession, playerApiError } from "@/lib/player-accounts/require-player";
import { scanQr } from "@/lib/player-accounts/invitations";

export async function POST(_request: Request, { params }: { params: { token: string } }) {
  try {
    const session = await requirePlayerSession();
    if (!session.ok) return session.response;
    const result = await scanQr({ token: params.token, userId: session.user.id });
    return NextResponse.json({ ok: true, status: result.status, message: "Esperá a que el encargado confirme la vinculación." });
  } catch (error) {
    return playerApiError(error);
  }
}
