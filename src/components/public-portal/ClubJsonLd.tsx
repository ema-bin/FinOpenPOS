import type { PublicClubProfile } from "@/lib/public-portal/types";
import { publicClubUrl } from "@/lib/public-portal/site";

export function ClubJsonLd({ club }: { club: PublicClubProfile }) {
  if (!club.listed) return null;
  const data = {
    "@context": "https://schema.org",
    "@type": "SportsActivityLocation",
    name: club.name,
    description: club.shortDescription || club.description || undefined,
    url: publicClubUrl(club.slug),
    image: club.coverUrl || club.logoUrl || undefined,
    address: {
      "@type": "PostalAddress",
      streetAddress: club.address || undefined,
      addressLocality: club.city || undefined,
      addressRegion: club.province || undefined,
      addressCountry: "AR",
    },
    telephone: club.publicPhone || club.publicWhatsapp || undefined,
  };
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}
