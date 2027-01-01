export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { requirePlayerSession, playerApiError } from "@/lib/player-accounts/require-player";
import { confirmPlayerBooking } from "@/lib/player-accounts/booking";
import { takeRateLimit, clientIp } from "@/lib/player-accounts/rate-limit";

export async function POST(request: Request, { params }: { params: { slug: string } }) {
  try {
    const session = await requirePlayerSession();
    if (!session.ok) return session.response;
    if (!(await takeRateLimit(`book:${session.user.id}:${clientIp(request)}`, 10, 60_000))) {
      return NextResponse.json({ error: "Demasiados intentos. Probá de nuevo en un rato." }, { status: 429 });
    }
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const slotId = Number(body.slotId);
    const startTime = String(body.startTime ?? "");
    const endTime = String(body.endTime ?? "");
    const confirmationKey = String(body.confirmationKey ?? "");
    if (!Number.isInteger(slotId) || slotId <= 0 || !startTime || !endTime || confirmationKey.length < 8) {
      return NextResponse.json({ error: "Elegí un turno válido." }, { status: 400 });
    }
    const result = await confirmPlayerBooking({
      userId: session.user.id,
      slug: params.slug,
      slotId,
      startTime,
      endTime,
      pricePerPlayer: typeof body.pricePerPlayer === "number" ? body.pricePerPlayer : null,
      confirmationKey,
    });
    return NextResponse.json({
      ok: true,
      duplicate: Boolean(result.duplicate),
      message: "Tu turno quedó reservado.",
    });
  } catch (error) {
    return playerApiError(error);
  }
}
