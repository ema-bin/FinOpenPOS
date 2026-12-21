import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SITE_URL } from "@/app/producto/brand";

export const metadata: Metadata = {
  title: "¿Dónde querés jugar? | PadelCentral",
  description: "Encontrá tu complejo y consultá los turnos disponibles.",
  alternates: SITE_URL ? { canonical: "/jugar" } : undefined,
  robots: { index: true, follow: true },
};

export default function PlayLayout({ children }: { children: ReactNode }) {
  return children;
}
