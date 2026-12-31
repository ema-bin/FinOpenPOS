import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ClubContextError, clubIdForUser } from "@/lib/clubs/actor-club";

export type ClubUserTarget =
  | { ok: true; clubId: number }
  | { ok: false; response: NextResponse };

/**
 * El service role saltea RLS: antes de tocar una cuenta hay que comprobar que
 * sea del complejo de quien opera. Una cuenta de otro complejo, o de un jugador,
 * responde igual que una inexistente.
 */
export async function requireClubUser(
  service: SupabaseClient,
  actorId: string,
  targetId: string
): Promise<ClubUserTarget> {
  const clubId = await clubIdForUser(service, actorId);
  const [membership, platform] = await Promise.all([
    service.from("user_roles").select("user_id").eq("user_id", targetId).eq("club_id", clubId).maybeSingle(),
    service.from("platform_admins").select("*").in("user_id", [actorId, targetId]),
  ]);
  const error = membership.error ?? platform.error;
  if (error) {
    console.error("requireClubUser error:", error);
    return {
      ok: false,
      response: NextResponse.json({ error: "No se pudo verificar el usuario" }, { status: 500 }),
    };
  }
  if (!membership.data) {
    return { ok: false, response: NextResponse.json({ error: "El usuario no existe" }, { status: 404 }) };
  }

  // Tomar la cuenta de un administrador de la plataforma daría acceso a todos los complejos.
  const admins = (platform.data ?? []) as { user_id: string; scope?: string | null }[];
  const targetIsPlatform = admins.some((row) => row.user_id === targetId);
  const actorIsPlatform = admins.some((row) => row.user_id === actorId && row.scope !== "whatsapp");
  if (targetIsPlatform && actorId !== targetId && !actorIsPlatform) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Solo un administrador de la plataforma puede modificar esta cuenta." },
        { status: 403 }
      ),
    };
  }
  return { ok: true, clubId };
}

async function roleIsSystem(
  service: SupabaseClient,
  userId: string,
  clubId: number
): Promise<boolean> {
  const assignment = await service
    .from("user_roles")
    .select("role_id")
    .eq("user_id", userId)
    .eq("club_id", clubId)
    .maybeSingle();
  if (assignment.error) {
    console.error("roleIsSystem error:", assignment.error);
    throw new ClubContextError("No se pudo verificar el usuario", 500);
  }
  const roleId = Number((assignment.data as { role_id?: unknown } | null)?.role_id);
  if (!assignment.data || !Number.isInteger(roleId) || roleId <= 0) return false;

  const role = await service
    .from("roles")
    .select("is_system")
    .eq("id", roleId)
    .eq("club_id", clubId)
    .maybeSingle();
  if (role.error) {
    console.error("roleIsSystem error:", role.error);
    throw new ClubContextError("No se pudo verificar el usuario", 500);
  }
  return (role.data as { is_system?: unknown } | null)?.is_system === true;
}

/** ¿La cuenta tiene hoy un rol de sistema (Admin) en este complejo? */
export async function userHasSystemRole(
  service: SupabaseClient,
  userId: string,
  clubId: number
): Promise<boolean> {
  return roleIsSystem(service, userId, clubId);
}

/**
 * ¿Quién puede asignar roles de sistema o modificar cuentas que los tienen?
 * Solo un Admin de sistema de este complejo, o un administrador de la
 * plataforma (alcance completo; el de WhatsApp no cuenta).
 */
export async function actorCanManageSystemAccounts(
  service: SupabaseClient,
  actorId: string,
  clubId: number
): Promise<boolean> {
  const platform = await service
    .from("platform_admins")
    .select("scope")
    .eq("user_id", actorId)
    .maybeSingle();
  if (platform.error) {
    console.error("actorCanManageSystemAccounts error:", platform.error);
    throw new ClubContextError("No se pudo verificar el usuario", 500);
  }
  if (platform.data && (platform.data as { scope?: unknown }).scope !== "whatsapp") {
    return true;
  }
  return roleIsSystem(service, actorId, clubId);
}
