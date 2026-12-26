export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { requirePlayerSession, playerApiError } from "@/lib/player-accounts/require-player";
import { acceptInvitation } from "@/lib/player-accounts/invitations";

export async function POST(_request: Request, { params }: { params: { token: string } }) {
  try {
    const session = await requirePlayerSession();
    if (!session.ok) return session.response;
    const result = await acceptInvitation({ token: params.token, userId: session.user.id });
    return NextResponse.json({
      ok: true,
      status: result.status,
      message: result.status === "linked" ? "Ya estás vinculado." : "Recibimos tu solicitud. El complejo la va a revisar.",
    });
  } catch (error) {
    return playerApiError(error);
  }
}
