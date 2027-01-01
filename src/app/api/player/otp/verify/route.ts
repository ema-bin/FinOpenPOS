export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { requirePlayerSession, playerApiError } from "@/lib/player-accounts/require-player";
import { verifyPhoneOtp } from "@/lib/player-accounts/otp";
import { takeRateLimit, clientIp } from "@/lib/player-accounts/rate-limit";

export async function POST(request: Request) {
  try {
    const session = await requirePlayerSession();
    if (!session.ok) return session.response;
    if (!(await takeRateLimit(`otp-verify:${session.user.id}:${clientIp(request)}`, 12, 10 * 60_000))) {
      return NextResponse.json({ error: "Demasiados intentos. Probá de nuevo en un rato." }, { status: 429 });
    }
    const body = (await request.json().catch(() => ({}))) as { challengeId?: string; code?: string };
    const result = await verifyPhoneOtp({
      userId: session.user.id,
      challengeId: String(body.challengeId ?? ""),
      code: String(body.code ?? ""),
    });
    return NextResponse.json({ ok: true, phoneVerified: true, verifiedAt: result.verifiedAt });
  } catch (error) {
    return playerApiError(error);
  }
}
