export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { requirePlayerSession, playerApiError } from "@/lib/player-accounts/require-player";
import { toProfileDto, updatePlayerProfile } from "@/lib/player-accounts/profile";
import { normalizePhone } from "@/lib/player-accounts/phones";
import { takeRateLimit, clientIp } from "@/lib/player-accounts/rate-limit";

export async function GET() {
  try {
    const session = await requirePlayerSession();
    if (!session.ok) return session.response;
    return NextResponse.json({ account: toProfileDto(session.account) });
  } catch (error) {
    return playerApiError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await requirePlayerSession();
    if (!session.ok) return session.response;
    if (!takeRateLimit(`profile:${session.user.id}:${clientIp(request)}`, 20, 60_000)) {
      return NextResponse.json({ error: "Demasiados intentos. Probá de nuevo en un rato." }, { status: 429 });
    }
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const phone = typeof body.phone === "string" ? normalizePhone(body.phone).e164 ?? undefined : undefined;
    const account = await updatePlayerProfile(session.user.id, {
      firstName: typeof body.firstName === "string" ? body.firstName : undefined,
      lastName: typeof body.lastName === "string" ? body.lastName : undefined,
      city: typeof body.city === "string" ? body.city : undefined,
      province: typeof body.province === "string" ? body.province : undefined,
      phone,
    });
    return NextResponse.json({ account });
  } catch (error) {
    return playerApiError(error);
  }
}
