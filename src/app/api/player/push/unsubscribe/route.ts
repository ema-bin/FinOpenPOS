export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { requirePlayerSession, playerApiError } from "@/lib/player-accounts/require-player";
import { takeRateLimit, clientIp } from "@/lib/player-accounts/rate-limit";
import { parseEndpointOnly } from "@/lib/push/subscription-input";
import { findPushSubscriptionByEndpoint, revokePushSubscriptionByEndpoint } from "@/lib/push/store";
import { pushLog } from "@/lib/push/log";

/** Revoca la suscripción del dispositivo actual, identificada por endpoint. */
export async function POST(request: Request) {
  try {
    const session = await requirePlayerSession();
    if (!session.ok) return session.response;
    if (!(await takeRateLimit(`push-unsub:${session.user.id}:${clientIp(request)}`, 20, 60_000))) {
      return NextResponse.json({ error: "Demasiados intentos. Probá de nuevo en un rato." }, { status: 429 });
    }
    const endpoint = parseEndpointOnly(await request.json().catch(() => null));
    if (!endpoint) return NextResponse.json({ error: "La suscripción no es válida." }, { status: 400 });
    const existing = await findPushSubscriptionByEndpoint(endpoint);
    if (!existing || existing.player_account_id !== session.user.id) {
      return NextResponse.json({ ok: true });
    }
    await revokePushSubscriptionByEndpoint(session.user.id, endpoint);
    pushLog("subscription_revoked", { user: session.user.id.slice(0, 8) });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return playerApiError(error);
  }
}
