import { createServiceClient } from "@/lib/supabase/service";
import { resolvePlayerAccountFlags, type ClubPlayerAccountSettings, type PlayerAccountFlags } from "./flags";
import { PlayerAccountError } from "./types";

export async function loadClubAccountContext(slug: string): Promise<{
  clubId: number;
  slug: string;
  name: string;
  flags: PlayerAccountFlags;
  settings: ClubPlayerAccountSettings | null;
}> {
  const service = createServiceClient();
  const { data: page, error } = await service
    .from("club_public_pages")
    .select("club_id, slug, public_name, enabled")
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw new PlayerAccountError("No pudimos leer el complejo.", 500, "club_read_failed");
  if (!page?.enabled || !page.slug) throw new PlayerAccountError("No encontramos ese complejo.", 404, "club_not_found");

  const { data: club } = await service.from("clubs").select("id, name").eq("id", page.club_id).maybeSingle();
  const { data: settings } = await service
    .from("club_player_account_settings")
    .select("*")
    .eq("club_id", page.club_id)
    .maybeSingle();

  return {
    clubId: Number(page.club_id),
    slug: page.slug,
    name: (page.public_name || club?.name || "Complejo").trim(),
    flags: resolvePlayerAccountFlags(page.slug, settings),
    settings: settings ?? null,
  };
}

export async function loadClubAccountContextById(clubId: number): Promise<{
  clubId: number;
  slug: string | null;
  name: string;
  flags: PlayerAccountFlags;
  settings: ClubPlayerAccountSettings | null;
}> {
  const service = createServiceClient();
  const { data: page } = await service
    .from("club_public_pages")
    .select("club_id, slug, public_name")
    .eq("club_id", clubId)
    .maybeSingle();
  const { data: club } = await service.from("clubs").select("id, name").eq("id", clubId).maybeSingle();
  const { data: settings } = await service.from("club_player_account_settings").select("*").eq("club_id", clubId).maybeSingle();
  const slug = page?.slug ?? null;
  return {
    clubId,
    slug,
    name: (page?.public_name || club?.name || "Complejo").trim(),
    flags: resolvePlayerAccountFlags(slug, settings),
    settings: settings ?? null,
  };
}
