import type { Metadata } from "next";
import { ClubPublicView } from "@/components/public-portal/ClubPublicView";
import { loadPublishedClub } from "@/lib/public-portal/load-page";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  try {
    const club = await loadPublishedClub(params.slug, false);
    return {
      title: `Turnos | ${club.name}`,
      description: `Consultá la disponibilidad de canchas de ${club.name}.`,
      robots: { index: false, follow: true },
    };
  } catch (error) {
    if (error && typeof error === "object" && "digest" in error) throw error;
    return { title: "Turnos", robots: { index: false, follow: false } };
  }
}

export default async function ClubPublicSlotsPage({
  params,
  searchParams,
}: {
  params: { slug: string };
  searchParams: { preview?: string; fecha?: string; cancha?: string; vista?: string };
}) {
  const preview = searchParams.preview === "1";
  const club = await loadPublishedClub(params.slug, preview);
  return (
    <ClubPublicView
      club={club}
      section="turnos"
      initialDate={searchParams.fecha ?? null}
      initialCourt={searchParams.cancha ?? null}
      initialVista={searchParams.vista ?? null}
      preview={preview}
    />
  );
}
