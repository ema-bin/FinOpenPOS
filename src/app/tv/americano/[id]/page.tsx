import { notFound } from "next/navigation";
import { AmericanoTv } from "@/components/americano/tv-screen";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

export default function Page({ params }: { params: { id: string } }) {
  const tournamentId = Number(params.id);
  if (!Number.isInteger(tournamentId)) notFound();
  return <AmericanoTv tournamentId={tournamentId} />;
}
