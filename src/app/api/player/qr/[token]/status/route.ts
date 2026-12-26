export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { requirePlayerSession, playerApiError } from "@/lib/player-accounts/require-player";
import { previewInvitation } from "@/lib/player-accounts/invitations";
import { getActiveLink } from "@/lib/player-accounts/links";
import { loadClubAccountContext } from "@/lib/player-accounts/club-settings";

export async function GET(_request: Request, { params }: { params: { token: string } }) {
  try {
    const session = await requirePlayerSession();
    if (!session.ok) return session.response;
    const preview = await previewInvitation(params.token);
    let linked = false;
    if (preview.clubSlug) {
      const club = await loadClubAccountContext(preview.clubSlug);
      linked = Boolean(await getActiveLink(session.user.id, club.clubId));
    }
    return NextResponse.json({ ...preview, linked });
  } catch (error) {
    return playerApiError(error);
  }
}
