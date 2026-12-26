export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { requirePlayerSession, playerApiError } from "@/lib/player-accounts/require-player";
import { createSelfServiceRequest } from "@/lib/player-accounts/links";
import { takeRateLimit, clientIp } from "@/lib/player-accounts/rate-limit";

export async function POST(request: Request, { params }: { params: { slug: string } }) {
  try {
    const session = await requirePlayerSession();
    if (!session.ok) return session.response;
    if (!takeRateLimit(`link:${session.user.id}:${clientIp(request)}`, 8, 60_000)) {
      return NextResponse.json({ error: "Demasiados intentos. Probá de nuevo en un rato." }, { status: 429 });
    }
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const firstName = String(body.firstName ?? session.account.first_name ?? "").trim();
    const lastName = String(body.lastName ?? session.account.last_name ?? "").trim();
    const phone = String(body.phone ?? session.account.phone_e164 ?? "").trim();
    if (!firstName || !lastName || !phone) {
      return NextResponse.json({ error: "Completá nombre, apellido y teléfono." }, { status: 400 });
    }
    const result = await createSelfServiceRequest({
      userId: session.user.id,
      slug: params.slug,
      firstName,
      lastName,
      phone,
      phoneVerified: Boolean(session.account.phone_verified_at && session.account.phone_e164),
    });
    return NextResponse.json({ ok: true, message: result.publicMessage, status: "PENDING" });
  } catch (error) {
    return playerApiError(error);
  }
}
