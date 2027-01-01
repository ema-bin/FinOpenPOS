export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { requirePlayerSession, playerApiError, providerLinkIdentity } from "@/lib/player-accounts/require-player";
import { createSelfServiceRequest } from "@/lib/player-accounts/links";
import { takeRateLimit, clientIp } from "@/lib/player-accounts/rate-limit";

export async function POST(request: Request, { params }: { params: { slug: string } }) {
  try {
    const session = await requirePlayerSession();
    if (!session.ok) return session.response;
    if (!(await takeRateLimit(`link:${session.user.id}:${clientIp(request)}`, 8, 60_000))) {
      return NextResponse.json({ error: "Demasiados intentos. Probá de nuevo en un rato." }, { status: 429 });
    }
    const identity = providerLinkIdentity(session.user, session.account);
    if (!identity.firstName || !identity.lastName) {
      return NextResponse.json(
        { error: "Tu cuenta no trae nombre y apellido. Pedí ayuda al encargado para vincular tu ficha." },
        { status: 400 }
      );
    }
    const result = await createSelfServiceRequest({
      userId: session.user.id,
      slug: params.slug,
      firstName: identity.firstName,
      lastName: identity.lastName,
      phone: identity.phone,
      phoneVerified: identity.phoneVerified,
      emailVerified: identity.emailVerified,
      allowAutoLink: identity.emailVerified,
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
