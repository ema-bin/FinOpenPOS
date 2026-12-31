import { playerOriginFrom } from "@/lib/hosts/config";

export function publicSiteOrigin(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "").trim().replace(/\/$/, "");
}

/** Origen de las páginas de jugadores (app. en producción). Vacío si no hay sitio configurado. */
export function playerSiteOrigin(): string {
  return playerOriginFrom(publicSiteOrigin());
}

export function publicClubUrl(slug: string, path = ""): string {
  const origin = playerSiteOrigin();
  const suffix = path ? `/${path.replace(/^\//, "")}` : "";
  return origin ? `${origin}/${slug}${suffix}` : `/${slug}${suffix}`;
}
