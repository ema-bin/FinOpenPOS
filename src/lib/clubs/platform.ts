import { cookies } from "next/headers";
import { publicFailureMessage } from "@/lib/api-error";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { decodeJwtPayload } from "@/lib/auth/session-permissions";
import {
  accessTokenFromAuthCookies,
  platformScopeFromClaims,
  type PlatformScope,
} from "@/lib/clubs/session-club";

export class PlatformError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "PlatformError";
  }
}

type PlatformRow = { user_id: string; scope?: string | null };

function scopeOf(row: PlatformRow): PlatformScope {
  return row.scope === "whatsapp" ? "whatsapp" : "full";
}

/** Quien está en platform_admins. full = todo. whatsapp = solo el número central. */
export async function requirePlatformAccess(
  allowed: PlatformScope | "any" = "full"
): Promise<{ userId: string; scope: PlatformScope }> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new PlatformError("Unauthorized", 401);

  const token = accessTokenFromAuthCookies(cookies().getAll());
  const claims = token ? decodeJwtPayload(token) : null;
  const claimed = platformScopeFromClaims(claims);
  if (!claimed) throw new PlatformError("No disponible", 404);

  const service = createServiceClient();
  const withScope = await service
    .from("platform_admins")
    .select("user_id, scope")
    .eq("user_id", user.id)
    .maybeSingle();
  let row = withScope.data as PlatformRow | null;
  let error = withScope.error;
  if (error && (error.code === "42703" || /scope/i.test(error.message))) {
    const legacy = await service.from("platform_admins").select("user_id").eq("user_id", user.id).maybeSingle();
    row = legacy.data as PlatformRow | null;
    error = legacy.error;
  }
  if (error) {
    console.error("requirePlatformAccess:", error);
    throw new PlatformError(publicFailureMessage(error), 500);
  }
  if (!row) throw new PlatformError("No disponible", 404);

  const scope = scopeOf(row);
  if (allowed !== "any" && scope !== allowed) throw new PlatformError("No disponible", 404);
  return { userId: user.id, scope };
}

/** Administrador completo: complejos, solicitudes y WhatsApp. */
export async function requirePlatformAdmin(): Promise<{ userId: string; scope: PlatformScope }> {
  return requirePlatformAccess("full");
}

/** Número central: el administrador completo y el que solo ve WhatsApp. */
export async function requirePlatformMember(): Promise<{ userId: string; scope: PlatformScope }> {
  return requirePlatformAccess("any");
}
