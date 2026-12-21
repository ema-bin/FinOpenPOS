import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { clubIdForUser } from "@/lib/clubs/actor-club";
import { loadPublicClubProfile, resolvePublicClub } from "@/lib/public-portal/store";
import type { PublicClubProfile } from "@/lib/public-portal/types";

export async function loadPublishedClub(
  slug: string,
  preview: boolean
): Promise<PublicClubProfile> {
  const service = createServiceClient();
  let previewClubId: number | null = null;
  if (preview) {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) previewClubId = await clubIdForUser(service, user.id);
  }
  const resolved = await resolvePublicClub(service, slug, { previewClubId });
  if (!resolved) notFound();
  if (resolved.redirectTo) redirect(`/${resolved.redirectTo}`);
  const profile = await loadPublicClubProfile(service, resolved.clubId);
  if (!profile) notFound();
  return profile;
}
