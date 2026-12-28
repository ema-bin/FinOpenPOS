export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { requirePlayerSession, playerApiError } from "@/lib/player-accounts/require-player";
import { confirmSelfServiceLink } from "@/lib/player-accounts/links";
import { normalizePersonName } from "@/lib/player-accounts/names";
import { phonesMatch } from "@/lib/player-accounts/phones";
import { takeRateLimit, clientIp } from "@/lib/player-accounts/rate-limit";

export async function POST(request: Request, { params }: { params: { slug: string } }) {
  try {
    const session = await requirePlayerSession();
    if (!session.ok) return session.response;
    if (!takeRateLimit(`link-confirm:${session.user.id}:${clientIp(request)}`, 8, 60_000)) {
      return NextResponse.json({ error: "Demasiados intentos. Probá de nuevo en un rato." }, { status: 429 });
    }
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const playerId = Number(body.playerId);
    if (!Number.isInteger(playerId) || playerId <= 0) {
      return NextResponse.json({ error: "Falta la ficha a confirmar." }, { status: 400 });
    }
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
    const result = await confirmSelfServiceLink({
      userId: session.user.id,
      slug: params.slug,
      playerId,
      firstName,
      lastName,
      phone: phone || null,
      phoneVerified,
      emailVerified,
      allowAutoLink: namesFromAccount && emailVerified,
    });
    return NextResponse.json({ ok: true, message: result.publicMessage, status: result.status, linked: true });
  } catch (error) {
    return playerApiError(error);
  }
}
