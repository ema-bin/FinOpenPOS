export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { recordPlayerAccountAudit } from "@/lib/player-accounts/audit";

export async function POST() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) {
    await recordPlayerAccountAudit({ actorId: user.id, userId: user.id, action: "player_logout" });
  }
  // Sin "local", Supabase cierra la sesión en todos los dispositivos.
  await supabase.auth.signOut({ scope: "local" });
  return NextResponse.json({ ok: true });
}
