import type { ReactNode } from "react";
import { PublicShell } from "@/components/public-portal/PublicShell";

export default function ClubPublicLayout({ children }: { children: ReactNode }) {
  return <PublicShell>{children}</PublicShell>;
}
