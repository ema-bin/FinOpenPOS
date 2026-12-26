export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { clubOnlineBookingState } from "@/lib/player-accounts/booking";
import { getCurrentPlayerForClub } from "@/lib/player-accounts/current-player";
import { globalPlayerAccountFlags } from "@/lib/player-accounts/flags";
import { playerApiError } from "@/lib/player-accounts/require-player";

export async function GET(_request: Request, { params }: { params: { slug: string } }) {
  try {
    if (!globalPlayerAccountFlags().accounts) {
      return NextResponse.json({ enabled: false, authenticated: false, linked: false });
    }
    const club = await clubOnlineBookingState(params.slug);
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const linked = user ? Boolean(await getCurrentPlayerForClub(user.id, club.clubId)) : false;
    return NextResponse.json({
      enabled: club.onlineBooking,
      authenticated: Boolean(user),
      linked,
    });
  } catch (error) {
    return playerApiError(error);
  }
}
