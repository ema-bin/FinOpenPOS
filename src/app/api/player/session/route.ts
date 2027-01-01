export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { globalPlayerAccountFlags } from "@/lib/player-accounts/flags";
import { loadPlayerAccount } from "@/lib/player-accounts/session";
import { toProfileDto } from "@/lib/player-accounts/profile";

export async function GET() {
  const flags = globalPlayerAccountFlags();
  if (!flags.accounts) {
    return NextResponse.json({ enabled: false, authenticated: false, account: null });
  }
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ enabled: true, authenticated: false, account: null });
  const account = await loadPlayerAccount(user.id);
  return NextResponse.json({
    enabled: true,
    authenticated: true,
    userId: user.id,
    account: account ? toProfileDto(account) : { firstName: null, lastName: null, email: user.email ?? null, avatarUrl: null },
  });
}
