export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { globalPlayerAccountFlags } from "@/lib/player-accounts/flags";
import { clubPlayerStatus } from "@/lib/player-accounts/profile";
import { loadClubAccountContext } from "@/lib/player-accounts/club-settings";
import { playerApiError } from "@/lib/player-accounts/require-player";

export async function GET(_request: Request, { params }: { params: { slug: string } }) {
  try {
    if (!globalPlayerAccountFlags().accounts) {
      return NextResponse.json({ enabled: false, authenticated: false, linked: false, pending: false });
    }
    const club = await loadClubAccountContext(params.slug);
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const status = await clubPlayerStatus(user?.id ?? null, params.slug);
    return NextResponse.json({ enabled: club.flags.accounts, flags: club.flags, ...status });
  } catch (error) {
    return playerApiError(error);
  }
}
