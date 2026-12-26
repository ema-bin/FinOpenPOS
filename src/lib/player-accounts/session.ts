import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { PlayerAccountError, type PlayerAccountRecord } from "./types";

export async function requirePlayerUser() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new PlayerAccountError("Tenés que ingresar para continuar.", 401, "unauthorized");
  return user;
}

export async function loadPlayerAccount(userId: string): Promise<PlayerAccountRecord | null> {
  const service = createServiceClient();
  const { data, error } = await service.from("player_accounts").select("*").eq("user_id", userId).maybeSingle();
  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") {
      throw new PlayerAccountError("Falta aplicar el script de cuentas de jugadores.", 503, "schema_missing");
    }
    throw new PlayerAccountError("No pudimos leer tu cuenta.", 500, "account_read_failed");
  }
  return (data as PlayerAccountRecord | null) ?? null;
}

export async function ensurePlayerAccount(input: {
  userId: string;
  email?: string | null;
  emailVerified?: boolean;
  firstName?: string | null;
  lastName?: string | null;
  avatarUrl?: string | null;
  provider?: string | null;
  providerSubject?: string | null;
}): Promise<PlayerAccountRecord> {
  const service = createServiceClient();
  const existing = await loadPlayerAccount(input.userId);
  const now = new Date().toISOString();
  if (existing) {
    const { data, error } = await service
      .from("player_accounts")
      .update({
        email: input.email ?? existing.email,
        email_verified: input.emailVerified ?? existing.email_verified,
        first_name: existing.first_name ?? input.firstName ?? null,
        last_name: existing.last_name ?? input.lastName ?? null,
        avatar_url: input.avatarUrl ?? existing.avatar_url,
        last_login_at: now,
        updated_at: now,
      })
      .eq("user_id", input.userId)
      .select("*")
      .single();
    if (error) throw new PlayerAccountError("No pudimos actualizar tu cuenta.", 500, "account_update_failed");
    return data as PlayerAccountRecord;
  }

  const { data, error } = await service
    .from("player_accounts")
    .insert({
      user_id: input.userId,
      email: input.email ?? null,
      email_verified: Boolean(input.emailVerified),
      first_name: input.firstName ?? null,
      last_name: input.lastName ?? null,
      avatar_url: input.avatarUrl ?? null,
      auth_provider: input.provider ?? null,
      provider_subject: input.providerSubject ?? null,
      last_login_at: now,
    })
    .select("*")
    .single();
  if (error) throw new PlayerAccountError("No pudimos crear tu cuenta.", 500, "account_create_failed");
  return data as PlayerAccountRecord;
}

export function splitDisplayName(fullName: string | null | undefined): { firstName: string | null; lastName: string | null } {
  const parts = (fullName ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: null, lastName: null };
  if (parts.length === 1) return { firstName: parts[0], lastName: null };
  return { firstName: parts[0], lastName: parts.slice(1).join(" ") };
}
