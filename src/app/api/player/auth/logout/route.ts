export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { recordPlayerAccountAudit } from "@/lib/player-accounts/audit";

export async function POST(request: Request) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) {
    await recordPlayerAccountAudit({ actorId: user.id, userId: user.id, action: "player_logout" });
    const body = (await request.json().catch(() => ({}))) as { endpoint?: unknown };
    if (typeof body.endpoint === "string") {
      const { parseEndpointOnly } = await import("@/lib/push/subscription-input");
      const { revokePushSubscriptionByEndpoint } = await import("@/lib/push/store");
      const endpoint = parseEndpointOnly({ endpoint: body.endpoint });
      if (endpoint) {
        await revokePushSubscriptionByEndpoint(user.id, endpoint).catch(() => undefined);
      }
    }
  }
  // Sin "local", Supabase cierra la sesión en todos los dispositivos.
  await supabase.auth.signOut({ scope: "local" });
  return NextResponse.json({ ok: true });
}
