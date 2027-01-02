export const RESERVED_PUBLIC_SLUGS = new Set([
  "admin",
  "api",
  "auth",
  "error",
  "login",
  "privacidad",
  "home",
  "producto",
  "sin-acceso",
  "tv",
  "jugar",
  "dashboard",
  "registro",
  "configuracion",
  "club",
  "clubs",
  "favicon.ico",
  "robots.txt",
  "sitemap.xml",
  "meta",
  "_next",
  "turnos",
  "informacion",
  "torneos",
  "ranking",
  "clases",
  "packs",
  "streaming",
  "profesores",
  "reservas",
  "eventos",
  "ingresar",
  "perfil",
  "mis-complejos",
  "mis-solicitudes",
  "vincular",
  "mis-turnos",
  "notificaciones",
]);

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function normalizePublicSlug(value: string | null | undefined): string {
  return (value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

export function suggestPublicSlug(name: string | null | undefined): string {
  return normalizePublicSlug(name);
}

export function publicSlugError(slug: string): string | null {
  if (!slug) return "Indicá un slug.";
  if (slug.length < 2) return "El slug tiene que tener al menos 2 caracteres.";
  if (!SLUG_RE.test(slug)) return "Usá solo minúsculas, números y guiones.";
  if (RESERVED_PUBLIC_SLUGS.has(slug)) return "Ese slug está reservado por el sistema.";
  return null;
}

export function isPublicPlayerPath(pathname: string): boolean {
  if (pathname === "/jugar" || pathname.startsWith("/jugar/")) return true;
  if (pathname === "/sitemap.xml" || pathname === "/robots.txt") return true;
  if (pathname === "/ingresar" || pathname.startsWith("/ingresar/")) return true;
  if (pathname === "/vincular" || pathname.startsWith("/vincular/")) return true;
  const parts = pathname.split("/").filter(Boolean);
  if (parts.length < 1 || parts.length > 2) return false;
  if (RESERVED_PUBLIC_SLUGS.has(parts[0])) return false;
  if (!SLUG_RE.test(parts[0])) return false;
  if (parts.length === 2 && parts[1] !== "turnos" && parts[1] !== "informacion") return false;
  return true;
}
