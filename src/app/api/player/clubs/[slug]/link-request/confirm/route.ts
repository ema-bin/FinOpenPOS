export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { requirePlayerSession, playerApiError, providerLinkIdentity } from "@/lib/player-accounts/require-player";
import { confirmSelfServiceLink } from "@/lib/player-accounts/links";
import { takeRateLimit, clientIp } from "@/lib/player-accounts/rate-limit";

export async function POST(request: Request, { params }: { params: { slug: string } }) {
  try {
    const session = await requirePlayerSession();
    if (!session.ok) return session.response;
    if (!(await takeRateLimit(`link-confirm:${session.user.id}:${clientIp(request)}`, 8, 60_000))) {
      return NextResponse.json({ error: "Demasiados intentos. Probá de nuevo en un rato." }, { status: 429 });
    }
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const playerId = Number(body.playerId);
    if (!Number.isInteger(playerId) || playerId <= 0) {
      return NextResponse.json({ error: "Falta la ficha a confirmar." }, { status: 400 });
    }
    const identity = providerLinkIdentity(session.user, session.account);
    if (!identity.firstName || !identity.lastName) {
      return NextResponse.json(
        { error: "Tu cuenta no trae nombre y apellido. Pedí ayuda al encargado para vincular tu ficha." },
        { status: 400 }
      );
    }
    const result = await confirmSelfServiceLink({
      userId: session.user.id,
      slug: params.slug,
      playerId,
      firstName: identity.firstName,
      lastName: identity.lastName,
      phone: identity.phone,
      phoneVerified: identity.phoneVerified,
      emailVerified: identity.emailVerified,
      allowAutoLink: identity.emailVerified,
    });
    return NextResponse.json({ ok: true, message: result.publicMessage, status: result.status, linked: true });
  } catch (error) {
    return playerApiError(error);
  }
}
