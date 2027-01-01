export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { requirePlayerSession, playerApiError } from "@/lib/player-accounts/require-player";
import { takeRateLimit, clientIp } from "@/lib/player-accounts/rate-limit";
import { parseEndpointOnly } from "@/lib/push/subscription-input";
import { findPushSubscriptionByEndpoint } from "@/lib/push/store";
import { sendTestNotification } from "@/lib/push/service";
import { vapidConfigured } from "@/lib/push/vapid";

export async function POST(request: Request) {
  try {
    const session = await requirePlayerSession();
    if (!session.ok) return session.response;
    if (!vapidConfigured()) {
      return NextResponse.json({ error: "Las notificaciones push todavía no están disponibles." }, { status: 503 });
    }
    if (!(await takeRateLimit(`push-test:${session.user.id}:${clientIp(request)}`, 3, 15 * 60_000))) {
      return NextResponse.json({ error: "Esperá un momento antes de enviar otra prueba." }, { status: 429 });
    }
    const endpoint = parseEndpointOnly(await request.json().catch(() => null));
    if (!endpoint) {
      return NextResponse.json({ error: "No encontramos la suscripción de este dispositivo." }, { status: 400 });
    }
    const existing = await findPushSubscriptionByEndpoint(endpoint);
    if (!existing || existing.player_account_id !== session.user.id || existing.status !== "ACTIVE") {
      return NextResponse.json({ error: "Este dispositivo no tiene las notificaciones activas." }, { status: 409 });
    }
    const result = await sendTestNotification(session.user.id, existing.id);
    if (result.accepted === 0) {
      return NextResponse.json(
        {
          ok: false,
          accepted: false,
          error: "El servicio de notificaciones no aceptó el envío. Probá de nuevo o reactivá las notificaciones.",
        },
        { status: 502 }
      );
    }
    return NextResponse.json({
      ok: true,
      accepted: true,
      message: "El servicio de notificaciones aceptó el envío. Si no aparece, revisá los permisos del dispositivo.",
    });
  } catch (error) {
    const status = typeof error === "object" && error && "status" in error ? Number((error as { status?: number }).status) : 0;
    if (status === 503) {
      return NextResponse.json({ error: error instanceof Error ? error.message : "No disponible." }, { status: 503 });
    }
    return playerApiError(error);
  }
}
