export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { requirePlayerSession, playerApiError } from "@/lib/player-accounts/require-player";
import { createSelfServiceRequest } from "@/lib/player-accounts/links";
import { normalizePersonName } from "@/lib/player-accounts/names";
import { phonesMatch } from "@/lib/player-accounts/phones";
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
    if (!firstName || !lastName) {
      return NextResponse.json({ error: "Completá nombre y apellido." }, { status: 400 });
    }
    const namesFromAccount =
      normalizePersonName(firstName) === normalizePersonName(session.account.first_name) &&
      normalizePersonName(lastName) === normalizePersonName(session.account.last_name);
    const accountPhoneVerified = Boolean(session.account.phone_verified_at && session.account.phone_e164);
    const phoneVerified = accountPhoneVerified && (!phone || phonesMatch(phone, session.account.phone_e164));
    const emailVerified = Boolean(session.account.email_verified);
    const result = await createSelfServiceRequest({
      userId: session.user.id,
      slug: params.slug,
      firstName,
      lastName,
      phone: phone || null,
      phoneVerified,
      emailVerified,
      allowAutoLink: namesFromAccount && emailVerified,
    });
    return NextResponse.json({
      ok: true,
      message: result.publicMessage,
      status: result.status,
      linked: false,
      candidate: result.candidate ?? null,
    });
  } catch (error) {
    return playerApiError(error);
  }
}
