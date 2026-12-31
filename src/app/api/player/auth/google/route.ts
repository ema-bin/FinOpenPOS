export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSecureRequest } from "@/lib/supabase/secure-cookies";
import { globalPlayerAccountFlags } from "@/lib/player-accounts/flags";
import { safePlayerReturnPath } from "@/lib/player-accounts/redirects";

export async function POST(request: Request) {
  if (!globalPlayerAccountFlags().accounts) {
    return NextResponse.json({ error: "Esta función todavía no está disponible." }, { status: 403 });
  }
  const body = (await request.json().catch(() => ({}))) as { next?: string };
  const next = safePlayerReturnPath(body.next, "/jugar");
  const origin = new URL(request.url).origin;
  const supabase = createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}`,
      queryParams: { prompt: "select_account" },
      skipBrowserRedirect: true,
    },
  });
  if (error || !data.url) {
    return NextResponse.json({ error: "No pudimos iniciar el ingreso con Google." }, { status: 502 });
  }
  const response = NextResponse.json({ url: data.url });
  response.cookies.set("pc_player_return", next, {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecureRequest(request.headers),
    path: "/",
    maxAge: 600,
  });
  return response;
}
