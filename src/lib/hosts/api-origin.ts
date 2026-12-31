import { NextResponse, type NextRequest } from "next/server";
import { APP_HOSTS, appForHost, originFor } from "./config";

/**
 * Control de origen de /api. No autoriza a nadie: solo evita que otro sitio use
 * la sesión del navegador (CSRF) y define quién puede leer api. desde un navegador (CORS).
 *
 * Los subdominios son "same-site": SameSite=Lax no alcanza para separarlos entre sí.
 */
const CORS_ORIGINS: ReadonlySet<string> = new Set([
  originFor("landing"),
  `https://www.${APP_HOSTS.landing}`,
  originFor("admin"),
  originFor("player"),
]);

const READ_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/** Las llaman otros servidores y se autentican con firma o secreto, no con cookies. */
const SERVER_TO_SERVER = ["/api/webhooks", "/api/whatsapp/flows", "/api/meta", "/api/cron"];

function isApiPath(pathname: string): boolean {
  return pathname === "/api" || pathname.startsWith("/api/");
}

function isServerToServer(pathname: string): boolean {
  return SERVER_TO_SERVER.some((base) => pathname === base || pathname.startsWith(`${base}/`));
}

function isSameHost(origin: string, host: string | null): boolean {
  if (!host) return false;
  try {
    const url = new URL(origin);
    return url.host === new URL(`${url.protocol}//${host}`).host;
  } catch {
    return false;
  }
}

function corsOrigin(request: NextRequest): string | null {
  if (appForHost(request.headers.get("host")) !== "api") return null;
  const origin = request.headers.get("origin");
  return origin && CORS_ORIGINS.has(origin) ? origin : null;
}

/** Respuesta a un preflight o a un origen no permitido; null si la request sigue. */
export function guardApiOrigin(request: NextRequest): NextResponse | null {
  const { pathname } = request.nextUrl;
  if (!isApiPath(pathname)) return null;

  const allowed = corsOrigin(request);

  if (request.method === "OPTIONS" && request.headers.has("access-control-request-method")) {
    if (!allowed) return NextResponse.json({ error: "Origen no permitido" }, { status: 403 });
    return new NextResponse(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE",
        "Access-Control-Allow-Headers": "Content-Type",
        "Access-Control-Max-Age": "600",
      },
    });
  }

  if (READ_METHODS.has(request.method) || isServerToServer(pathname) || allowed) return null;

  const origin = request.headers.get("origin");
  // Sin Origin no es un navegador moderno enviando un formulario o un fetch, salvo
  // que Sec-Fetch-Site diga lo contrario.
  const fetchSite = request.headers.get("sec-fetch-site");
  const trusted = origin
    ? isSameHost(origin, request.headers.get("host"))
    : fetchSite !== "cross-site" && fetchSite !== "same-site";
  return trusted ? null : NextResponse.json({ error: "Origen no permitido" }, { status: 403 });
}

/**
 * Permite leer la respuesta desde las aplicaciones propias. Sin
 * Allow-Credentials: las cookies no se comparten entre subdominios.
 */
export function withCors(request: NextRequest, response: NextResponse): NextResponse {
  if (!isApiPath(request.nextUrl.pathname) || appForHost(request.headers.get("host")) !== "api") return response;
  response.headers.append("Vary", "Origin");
  const allowed = corsOrigin(request);
  if (allowed) response.headers.set("Access-Control-Allow-Origin", allowed);
  return response;
}
