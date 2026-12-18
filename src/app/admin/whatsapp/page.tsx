"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { usePermissions } from "@/components/permissions-provider";

/** Las herramientas del número central viven en la plataforma. Los complejos configuran su atención en Configuración. */
export default function WhatsAppPage() {
  const router = useRouter();
  const { isPlatform, canRead, loading } = usePermissions();

  useEffect(() => {
    if (loading) return;
    if (isPlatform) {
      router.replace("/admin/platform");
      return;
    }
    router.replace(canRead("users.manage") ? "/admin/club?tab=whatsapp" : "/admin");
  }, [loading, isPlatform, canRead, router]);

  return null;
}
