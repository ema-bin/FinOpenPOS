import { appForHost } from "@/lib/hosts/config";

/** Destino del enlace de confirmación: una ruta propia o uno de nuestros dominios. */
export function safeConfirmTarget(next: string | null, origin: string): string {
  if (!next) return "/";
  try {
    const target = new URL(next, origin);
    if (target.origin === origin) {
      // "/.//otro-sitio" se normaliza a "//otro-sitio", que el navegador toma como host.
      return target.pathname.startsWith("//") ? "/" : `${target.pathname}${target.search}${target.hash}`;
    }
    return target.protocol === "https:" && appForHost(target.host) ? target.href : "/";
  } catch {
    return "/";
  }
}
