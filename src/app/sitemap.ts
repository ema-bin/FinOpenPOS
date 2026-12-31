import type { MetadataRoute } from "next";
import { createServiceClient } from "@/lib/supabase/service";
import { playerSiteOrigin, publicSiteOrigin } from "@/lib/public-portal/site";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = publicSiteOrigin();
  if (!origin) return [];
  const playerOrigin = playerSiteOrigin();

  const entries: MetadataRoute.Sitemap = [
    { url: `${playerOrigin}/jugar`, changeFrequency: "daily", priority: 0.8 },
    { url: `${origin}/home`, changeFrequency: "weekly", priority: 0.6 },
  ];

  try {
    const service = createServiceClient();
    const { data, error } = await service
      .from("club_public_pages")
      .select("slug")
      .eq("enabled", true)
      .eq("listed", true)
      .not("slug", "is", null);
    if (error) return entries;
    for (const row of data ?? []) {
      const slug = String(row.slug ?? "");
      if (!slug) continue;
      entries.push({ url: `${playerOrigin}/${slug}`, changeFrequency: "daily", priority: 0.7 });
      entries.push({ url: `${playerOrigin}/${slug}/informacion`, changeFrequency: "weekly", priority: 0.5 });
    }
  } catch {
    return entries;
  }

  return entries;
}
