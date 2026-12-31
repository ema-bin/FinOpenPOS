import type { Metadata } from "next";
import { ClubJsonLd } from "@/components/public-portal/ClubJsonLd";
import { ClubPublicView } from "@/components/public-portal/ClubPublicView";
import { loadPublishedClub } from "@/lib/public-portal/load-page";
import { playerSiteOrigin, publicClubUrl } from "@/lib/public-portal/site";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  try {
    const club = await loadPublishedClub(params.slug, false);
    const title = `${club.name} | Turnos de pádel${club.city ? ` en ${club.city}` : ""}`;
    const description =
      club.shortDescription || `Consultá la disponibilidad de canchas y los horarios de ${club.name}.`;
    return {
      title,
      description,
      alternates: playerSiteOrigin() ? { canonical: publicClubUrl(club.slug) } : undefined,
      robots: club.listed ? { index: true, follow: true } : { index: false, follow: false },
      openGraph: {
        title,
        description,
        images: club.coverUrl ? [club.coverUrl] : undefined,
      },
    };
  } catch (error) {
    if (error && typeof error === "object" && "digest" in error) throw error;
    return { title: "Complejo", robots: { index: false, follow: false } };
  }
}

export default async function ClubPublicHomePage({
  params,
  searchParams,
}: {
  params: { slug: string };
  searchParams: { preview?: string; fecha?: string; cancha?: string; vista?: string };
}) {
  const preview = searchParams.preview === "1";
  const club = await loadPublishedClub(params.slug, preview);
  return (
    <>
      <ClubJsonLd club={club} />
      <ClubPublicView
        club={club}
        section="home"
        initialDate={searchParams.fecha ?? null}
        initialCourt={searchParams.cancha ?? null}
        initialVista={searchParams.vista ?? null}
        preview={preview}
      />
    </>
  );
}
