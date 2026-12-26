import { createServiceClient } from "@/lib/supabase/service";
import { PlayerAccountError } from "./types";

export type CurrentClubPlayer = {
  linkId: number;
  playerId: number;
  clubId: number;
  firstName: string;
  lastName: string;
  category: string | null;
  femaleCategory: string | null;
  status: string;
};

export async function getCurrentPlayerForClub(userId: string, clubId: number): Promise<CurrentClubPlayer | null> {
  const service = createServiceClient();
  const { data: link, error } = await service
    .from("player_account_links")
    .select("id, player_id, club_id, status")
    .eq("user_id", userId)
    .eq("club_id", clubId)
    .eq("status", "ACTIVE")
    .maybeSingle();
  if (error) {
    if (error.code === "42P01") throw new PlayerAccountError("Falta aplicar el script de cuentas de jugadores.", 503, "schema_missing");
    throw new PlayerAccountError("No pudimos leer tu ficha.", 500, "link_read_failed");
  }
  if (!link) return null;

  const { data: player, error: playerError } = await service
    .from("players")
    .select("id, club_id, first_name, last_name, status, category:categories!category_id(name), female_category:categories!female_category_id(name)")
    .eq("id", link.player_id)
    .eq("club_id", clubId)
    .maybeSingle();
  if (playerError) throw new PlayerAccountError("No pudimos leer tu ficha.", 500, "player_read_failed");
  if (!player || player.status === "inactive") return null;

  const pickName = (value: unknown): string | null => {
    if (value == null) return null;
    if (Array.isArray(value)) return (value[0] as { name?: string } | undefined)?.name ?? null;
    return (value as { name?: string }).name ?? null;
  };
  const category = pickName(player.category);
  const femaleCategory = pickName(player.female_category);
  return {
    linkId: Number(link.id),
    playerId: Number(player.id),
    clubId,
    firstName: player.first_name,
    lastName: player.last_name,
    category: category ?? null,
    femaleCategory: femaleCategory ?? null,
    status: player.status,
  };
}
