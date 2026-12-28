export const dynamic = "force-dynamic";

import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ensurePlayerAccount, splitDisplayName } from "@/lib/player-accounts/session";
import { safePlayerReturnPath } from "@/lib/player-accounts/redirects";
import { recordPlayerAccountAudit } from "@/lib/player-accounts/audit";

export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const code = url.searchParams.get("code");
  const next = safePlayerReturnPath(url.searchParams.get("next") ?? request.cookies.get("pc_player_return")?.value, "/jugar");
  const redirect = NextResponse.redirect(new URL(next, url.origin));

  if (!code) {
    return NextResponse.redirect(new URL("/ingresar?error=auth", url.origin));
  }

  const supabase = createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    return NextResponse.redirect(new URL("/ingresar?error=auth", url.origin));
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) {
    const meta = user.user_metadata ?? {};
    const names = splitDisplayName(typeof meta.full_name === "string" ? meta.full_name : typeof meta.name === "string" ? meta.name : null);
    const provider = typeof user.app_metadata?.provider === "string" ? user.app_metadata.provider : "google";
    await ensurePlayerAccount({
      userId: user.id,
      email: user.email,
      emailVerified: Boolean(user.email_confirmed_at),
      firstName: typeof meta.given_name === "string" ? meta.given_name : names.firstName,
      lastName: typeof meta.family_name === "string" ? meta.family_name : names.lastName,
      avatarUrl: typeof meta.avatar_url === "string" ? meta.avatar_url : typeof meta.picture === "string" ? meta.picture : null,
      provider,
      providerSubject: typeof meta.sub === "string" ? meta.sub : typeof meta.provider_id === "string" ? meta.provider_id : user.id,
    });
    await recordPlayerAccountAudit({ actorId: user.id, userId: user.id, action: "player_login", detail: { provider } });
  }

  redirect.cookies.set("pc_player_return", "", { path: "/", maxAge: 0 });
  return redirect;
}
