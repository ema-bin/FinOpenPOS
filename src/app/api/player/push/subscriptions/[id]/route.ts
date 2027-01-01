export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { requirePlayerSession, playerApiError } from "@/lib/player-accounts/require-player";
import { takeRateLimit, clientIp } from "@/lib/player-accounts/rate-limit";
import { findOwnPushSubscription, revokePushSubscription } from "@/lib/push/store";
import { pushLog } from "@/lib/push/log";

export async function DELETE(request: Request, { params }: { params: { id: string } }) {
  try {
    const session = await requirePlayerSession();
    if (!session.ok) return session.response;
    if (!(await takeRateLimit(`push-del:${session.user.id}:${clientIp(request)}`, 20, 60_000))) {
      return NextResponse.json({ error: "Demasiados intentos. Probá de nuevo en un rato." }, { status: 429 });
    }
    const id = params.id?.trim();
    if (!id) return NextResponse.json({ error: "Suscripción inválida." }, { status: 400 });
    const existing = await findOwnPushSubscription(session.user.id, id);
    if (!existing) return NextResponse.json({ error: "No encontramos esa suscripción." }, { status: 404 });
    await revokePushSubscription(session.user.id, id);
    pushLog("subscription_revoked", { user: session.user.id.slice(0, 8) });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return playerApiError(error);
  }
}
