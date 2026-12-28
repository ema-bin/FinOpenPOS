export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { playerAccountsTestAuthEnabled } from "@/lib/player-accounts/flags";
import { ensurePlayerAccount } from "@/lib/player-accounts/session";
import { playerApiError } from "@/lib/player-accounts/require-player";
import { recordPlayerAccountAudit } from "@/lib/player-accounts/audit";

export async function POST(request: Request) {
  if (!playerAccountsTestAuthEnabled()) {
    return NextResponse.json({ error: "No disponible" }, { status: 404 });
  }
  const body = (await request.json().catch(() => ({}))) as { email?: string; firstName?: string; lastName?: string };
  const email = String(body.email ?? "").trim().toLowerCase();
  const password = (process.env.PLAYER_ACCOUNTS_TEST_PASSWORD ?? "").trim();
  if (!email || !password) {
    return NextResponse.json({ error: "Falta configurar el acceso de prueba." }, { status: 400 });
  }

  const service = createServiceClient();
  const listed = await service.auth.admin.listUsers({ page: 1, perPage: 200 });
  const existing = listed.data.users.find((user) => user.email?.toLowerCase() === email);
  const user =
    existing ??
    (
      await service.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { given_name: body.firstName ?? "Jugador", family_name: body.lastName ?? "Prueba" },
      })
    ).data.user;
  if (!user) return NextResponse.json({ error: "No pudimos crear la cuenta de prueba." }, { status: 500 });

  try {
    await ensurePlayerAccount({
      userId: user.id,
      email,
      emailVerified: true,
      firstName: body.firstName ?? "Jugador",
      lastName: body.lastName ?? "Prueba",
      provider: "test",
      providerSubject: user.id,
    });
  } catch (error) {
    return playerApiError(error);
  }

  const supabase = createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return NextResponse.json({ error: "No pudimos iniciar la sesión de prueba." }, { status: 401 });
  await recordPlayerAccountAudit({ actorId: user.id, userId: user.id, action: "player_login", detail: { provider: "test" } });
  return NextResponse.json({ ok: true });
}
