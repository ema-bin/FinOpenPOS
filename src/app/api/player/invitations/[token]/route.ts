export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { previewInvitation } from "@/lib/player-accounts/invitations";
import { playerApiError } from "@/lib/player-accounts/require-player";
import { globalPlayerAccountFlags } from "@/lib/player-accounts/flags";

export async function GET(_request: Request, { params }: { params: { token: string } }) {
  try {
    if (!globalPlayerAccountFlags().accounts) {
      return NextResponse.json({ error: "Esta función todavía no está disponible." }, { status: 403 });
    }
    const preview = await previewInvitation(params.token);
    return NextResponse.json(preview);
  } catch (error) {
    return playerApiError(error);
  }
}
