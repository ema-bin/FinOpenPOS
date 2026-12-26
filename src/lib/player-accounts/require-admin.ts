import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/require-permission";
import { createServiceClient } from "@/lib/supabase/service";
import { clubIdForUser, ClubContextError } from "@/lib/clubs/actor-club";
import { loadClubAccountContextById } from "./club-settings";

export async function requirePlayerAdmin(level: "read" | "write" = "write") {
  const access = await requirePermission("players.manage", level);
  if (!access.ok) return access;
  try {
    const service = createServiceClient();
    const clubId = await clubIdForUser(service, access.userId);
    const club = await loadClubAccountContextById(clubId);
    return { ok: true as const, userId: access.userId, clubId, club };
  } catch (error) {
    if (error instanceof ClubContextError) {
      return { ok: false as const, response: NextResponse.json({ error: error.message }, { status: error.status }) };
    }
    throw error;
  }
}

export function adminDisabled() {
  return NextResponse.json({ error: "Esta función todavía no está disponible." }, { status: 403 });
}
