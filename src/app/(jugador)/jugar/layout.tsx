import type { Metadata } from "next";
import type { ReactNode } from "react";
import { playerSiteOrigin } from "@/lib/public-portal/site";

const PLAYER_ORIGIN = playerSiteOrigin();

export const metadata: Metadata = {
  title: "¿Dónde querés jugar? | PadelCentral",
  description: "Encontrá tu complejo y consultá los turnos disponibles.",
  alternates: PLAYER_ORIGIN ? { canonical: `${PLAYER_ORIGIN}/jugar` } : undefined,
  robots: { index: true, follow: true },
};

export default function PlayLayout({ children }: { children: ReactNode }) {
  return children;
}
