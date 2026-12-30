export const dynamic = 'force-dynamic'
import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { AppProviders } from "./providers";
import { Toaster } from "@/components/ui/sonner";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "PadelCentral",
  description: "Gestión integral para complejos de pádel.",
  icons: {
    icon: "/api/club/logo-image",
    shortcut: "/api/club/logo-image",
    apple: "/api/club/logo-image",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es-AR">
      <body className={inter.className}>
        <main>
          <AppProviders>
            {children}
            <Toaster richColors position="bottom-right" />
          </AppProviders>
        </main>
      </body>
    </html>
  );
}
