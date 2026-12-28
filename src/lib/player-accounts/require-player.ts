import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { globalPlayerAccountFlags } from "./flags";
import { ensurePlayerAccount, loadPlayerAccount, splitDisplayName } from "./session";
import { PlayerAccountError, type PlayerAccountRecord } from "./types";

export async function requirePlayerSession() {
  if (!globalPlayerAccountFlags().accounts) {
    return { ok: false as const, response: NextResponse.json({ error: "Esta función todavía no está disponible." }, { status: 403 }) };
  }
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false as const, response: NextResponse.json({ error: "Tenés que ingresar para continuar." }, { status: 401 }) };
  }
  const meta = user.user_metadata ?? {};
  const names = splitDisplayName(typeof meta.full_name === "string" ? meta.full_name : typeof meta.name === "string" ? meta.name : null);
  const account =
    (await loadPlayerAccount(user.id)) ??
    (await ensurePlayerAccount({
      userId: user.id,
      email: user.email,
      emailVerified: Boolean(user.email_confirmed_at),
      firstName: typeof meta.given_name === "string" ? meta.given_name : names.firstName,
      lastName: typeof meta.family_name === "string" ? meta.family_name : names.lastName,
      avatarUrl: typeof meta.avatar_url === "string" ? meta.avatar_url : typeof meta.picture === "string" ? meta.picture : null,
      provider: user.app_metadata?.provider ?? null,
      providerSubject: typeof meta.sub === "string" ? meta.sub : user.id,
    }));
  if (account.status !== "ACTIVE") {
    return { ok: false as const, response: NextResponse.json({ error: "Tu cuenta no está disponible." }, { status: 403 }) };
  }
  return { ok: true as const, user, account };
}

export function providerLinkIdentity(
  user: { user_metadata?: Record<string, unknown> | null },
  account: PlayerAccountRecord
) {
  const meta = user.user_metadata ?? {};
  const names = splitDisplayName(
    typeof meta.full_name === "string" ? meta.full_name : typeof meta.name === "string" ? meta.name : null
  );
  const firstName = (
    typeof meta.given_name === "string"
      ? meta.given_name
      : typeof meta.first_name === "string"
        ? meta.first_name
        : names.firstName
  )?.trim() ?? "";
  const lastName = (
    typeof meta.family_name === "string"
      ? meta.family_name
      : typeof meta.last_name === "string"
        ? meta.last_name
        : names.lastName
  )?.trim() ?? "";
  const phoneVerified = Boolean(account.phone_verified_at && account.phone_e164);
  return {
    firstName,
    lastName,
    phone: phoneVerified ? account.phone_e164 : null,
    phoneVerified,
    emailVerified: Boolean(account.email_verified),
  };
}

export function playerApiError(error: unknown) {
  if (error instanceof PlayerAccountError) {
    return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
  }
  return NextResponse.json({ error: "No pudimos completar la operación." }, { status: 500 });
}
