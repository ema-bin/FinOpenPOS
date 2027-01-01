import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { InstallPrompt } from "@/components/pwa/InstallPrompt";
import { PushOnboarding } from "@/components/pwa/PushOnboarding";
import { PwaRegistration } from "@/components/pwa/PwaRegistration";

/**
 * Grupo de rutas del jugador: no cambia ninguna URL, solo organiza el código.
 * La metadata y el viewport de PWA viven acá para que el panel administrativo
 * nunca se presente como la aplicación instalable.
 */
export const metadata: Metadata = {
  manifest: "/manifest.webmanifest",
  applicationName: "PadelCentral",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "PadelCentral",
  },
  icons: {
    icon: "/meta/padelcentral-app-icon.svg",
    apple: "/meta/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0b1220",
};

export default function PlayerLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <PwaRegistration />
      <InstallPrompt />
      <PushOnboarding />
    </>
  );
}
