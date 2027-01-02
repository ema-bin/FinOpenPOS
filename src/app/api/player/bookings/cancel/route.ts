export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { requirePlayerSession, playerApiError } from "@/lib/player-accounts/require-player";
import { cancelPlayerBooking } from "@/lib/player-accounts/booking";
import { takeRateLimit, clientIp } from "@/lib/player-accounts/rate-limit";

export async function POST(request: Request) {
  try {
    const session = await requirePlayerSession();
    if (!session.ok) return session.response;
    if (!(await takeRateLimit(`cancel:${session.user.id}:${clientIp(request)}`, 10, 60_000))) {
      return NextResponse.json({ error: "Demasiados intentos. Probá de nuevo en un rato." }, { status: 429 });
    }
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const slotId = Number(body.slotId);
    const clubId = Number(body.clubId);
    const confirmationKey = String(body.confirmationKey ?? "");
    if (!Number.isInteger(slotId) || slotId <= 0 || !Number.isInteger(clubId) || clubId <= 0 || confirmationKey.length < 8) {
      return NextResponse.json({ error: "Elegí una reserva válida." }, { status: 400 });
    }
    const result = await cancelPlayerBooking({
      userId: session.user.id,
      clubId,
      slotId,
      confirmationKey,
    });
    return NextResponse.json({
      ok: true,
      duplicate: Boolean(result.duplicate),
      message: result.releasedFixedDay
        ? "Se liberó este día. El turno fijo sigue para las demás semanas."
        : "Tu turno quedó cancelado.",
    });
  } catch (error) {
    return playerApiError(error);
  }
}
