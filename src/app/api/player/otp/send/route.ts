export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { requirePlayerSession, playerApiError } from "@/lib/player-accounts/require-player";
import { sendPhoneOtp } from "@/lib/player-accounts/otp";
import { takeRateLimit, clientIp } from "@/lib/player-accounts/rate-limit";
import { globalPlayerAccountFlags } from "@/lib/player-accounts/flags";

export async function POST(request: Request) {
  try {
    const session = await requirePlayerSession();
    if (!session.ok) return session.response;
    const ip = clientIp(request);
    if (!(await takeRateLimit(`otp:${session.user.id}:${ip}`, 5, 10 * 60_000))) {
      return NextResponse.json({ error: "Demasiados intentos. Probá de nuevo en un rato." }, { status: 429 });
    }
    const body = (await request.json().catch(() => ({}))) as { phone?: string };
    const result = await sendPhoneOtp({
      userId: session.user.id,
      phone: String(body.phone ?? ""),
      ip,
      clubOtpEnabled: globalPlayerAccountFlags().whatsappOtp,
    });
    return NextResponse.json({
      challengeId: result.challengeId,
      expiresInSeconds: result.expiresInSeconds,
      ...(result.mockCode ? { mockCode: result.mockCode } : {}),
    });
  } catch (error) {
    return playerApiError(error);
  }
}
