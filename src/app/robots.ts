import type { MetadataRoute } from "next";
import { publicSiteOrigin } from "@/lib/public-portal/site";

export default function robots(): MetadataRoute.Robots {
  const origin = publicSiteOrigin();
  return {
    rules: {
      userAgent: "*",
      allow: ["/jugar", "/producto", "/privacidad"],
      disallow: ["/admin", "/api", "/login", "/auth", "/tv"],
    },
    sitemap: origin ? `${origin}/sitemap.xml` : undefined,
  };
}
