export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { requirePlayerSession, playerApiError } from "@/lib/player-accounts/require-player";
import { takeRateLimit, clientIp } from "@/lib/player-accounts/rate-limit";
import { parsePushSubscriptionBody } from "@/lib/push/subscription-input";
import { listOwnPushSubscriptions, upsertPushSubscription } from "@/lib/push/store";
import { pushLog } from "@/lib/push/log";

export async function GET() {
  try {
    const session = await requirePlayerSession();
    if (!session.ok) return session.response;
    const subscriptions = await listOwnPushSubscriptions(session.user.id);
    return NextResponse.json({ subscriptions });
  } catch (error) {
    return playerApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requirePlayerSession();
    if (!session.ok) return session.response;
    if (!(await takeRateLimit(`push-sub:${session.user.id}:${clientIp(request)}`, 20, 60_000))) {
      return NextResponse.json({ error: "Demasiados intentos. Probá de nuevo en un rato." }, { status: 429 });
    }
    const parsed = parsePushSubscriptionBody(await request.json().catch(() => null));
    if (!parsed) {
      return NextResponse.json({ error: "La suscripción no es válida." }, { status: 400 });
    }
    const subscription = await upsertPushSubscription(
      session.user.id,
      parsed,
      request.headers.get("user-agent")
    );
    pushLog("subscription_registered", { platform: parsed.platform, user: session.user.id.slice(0, 8) });
    return NextResponse.json({ subscription });
  } catch (error) {
    const status = typeof error === "object" && error && "status" in error ? Number((error as { status?: number }).status) : 0;
    if (status === 409) {
      return NextResponse.json({ error: error instanceof Error ? error.message : "No se pudo registrar." }, { status: 409 });
    }
    return playerApiError(error);
  }
}
