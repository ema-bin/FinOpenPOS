import { isPlayerAccountPath } from "@/lib/player-accounts/redirects";
import { isPublicPlayerPath } from "@/lib/public-portal/slug";
import { appForHost, type HostApp } from "./config";

/**
 * - shared: funciona igual en cualquier dominio de páginas (API, pantallas, archivos técnicos).
 * - unknown: no corresponde a ninguna página existente.
 */
export type PathOwner = Exclude<HostApp, "api"> | "shared" | "unknown";

export type HostDecision =
  | { type: "continue" }
  | { type: "redirect"; app: HostApp; pathname: string }
  | { type: "rewrite"; pathname: string }
  | { type: "not-found" }
  | { type: "api-status" }
  | { type: "api-not-found" };

const CONTINUE: HostDecision = { type: "continue" };

const LANDING_PATHS = ["/home", "/producto", "/privacidad"];
const ADMIN_PATHS = ["/admin", "/login", "/sin-acceso", "/error", "/auth/confirm"];
const SHARED_PATHS = [
  "/api",
  // Las pantallas ya abiertas usan el origen donde se generó el enlace.
  "/tv",
  // El código de OAuth solo se puede canjear en el dominio que inició el ingreso.
  "/auth/callback",
  "/robots.txt",
  "/sitemap.xml",
  "/sw.js",
  "/manifest.webmanifest",
  "/offline.html",
  "/_next",
  // Destino interno del rewrite de rutas inexistentes: no reclasificarlo.
  "/_not-found",
  "/_vercel",
  "/.well-known",
];

function matches(pathname: string, bases: readonly string[]): boolean {
  return bases.some((base) => pathname === base || pathname.startsWith(`${base}/`));
}

export function pathOwner(pathname: string): PathOwner {
  if (matches(pathname, SHARED_PATHS)) return "shared";
  if (matches(pathname, ADMIN_PATHS)) return "admin";
  if (matches(pathname, LANDING_PATHS)) return "landing";
  if (isPlayerAccountPath(pathname) || isPublicPlayerPath(pathname)) return "player";
  return "unknown";
}

/**
 * Decide qué hacer con una request según su dominio. Es solo ruteo: "continue"
 * significa que sigue hacia la autorización de siempre, no que esté permitida.
 */
export function decideHostRoute(input: {
  host: string | null | undefined;
  pathname: string;
  method: string;
  searchParams: URLSearchParams;
}): HostDecision {
  const app = appForHost(input.host);
  if (!app) return CONTINUE;

  const { pathname } = input;

  if (app === "api") {
    if (matches(pathname, ["/api"])) return CONTINUE;
    return pathname === "/" ? { type: "api-status" } : { type: "api-not-found" };
  }

  // Los POST a páginas son server actions de pestañas abiertas: redirigirlos a
  // otro origen las rompe. Siguen pasando por la autorización de siempre.
  if (input.method !== "GET" && input.method !== "HEAD") return CONTINUE;

  if (pathname === "/") {
    if (app === "landing") return { type: "rewrite", pathname: "/home" };
    if (app === "player") return { type: "redirect", app: "player", pathname: "/jugar" };
    return CONTINUE;
  }

  const owner = pathOwner(pathname);
  if (owner === "shared") return CONTINUE;
  if (owner === "unknown") return app === "admin" ? CONTINUE : { type: "not-found" };

  // La vista previa de una página sin publicar necesita la sesión administrativa,
  // que solo existe en admin.
  if (owner === "player" && isPublicPlayerPath(pathname) && input.searchParams.get("preview") === "1") {
    if (app === "admin") return CONTINUE;
    if (app === "landing") return { type: "redirect", app: "admin", pathname };
  }

  return owner === app ? CONTINUE : { type: "redirect", app: owner, pathname };
}
