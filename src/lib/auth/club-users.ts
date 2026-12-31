import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { clubIdForUser } from "@/lib/clubs/actor-club";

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
