export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { requirePlayerSession, playerApiError } from "@/lib/player-accounts/require-player";
import { parseEndpointOnly } from "@/lib/push/subscription-input";
import { findPushSubscriptionByEndpoint } from "@/lib/push/store";

/** Indica si el endpoint local está asociado a la cuenta autenticada. */
export async function POST(request: Request) {
  try {
    const session = await requirePlayerSession();
    if (!session.ok) return session.response;
    const endpoint = parseEndpointOnly(await request.json().catch(() => null));
    if (!endpoint) return NextResponse.json({ registered: false, subscription: null });
    const existing = await findPushSubscriptionByEndpoint(endpoint);
    const owned = Boolean(existing && existing.player_account_id === session.user.id && existing.status === "ACTIVE");
    return NextResponse.json({
      registered: owned,
      subscription: owned
        ? { id: existing!.id, status: existing!.status, platform: existing!.platform, deviceLabel: existing!.device_label }
        : null,
    });
  } catch (error) {
    return playerApiError(error);
  }
}
