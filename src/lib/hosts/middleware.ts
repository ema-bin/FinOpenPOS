import { NextResponse, type NextRequest } from "next/server";
import { originFor } from "./config";
import { decideHostRoute } from "./routing";

const API_HEADERS = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

/**
 * Marca interna del rewrite a /_not-found. Sin esto, la segunda pasada del
 * middleware ve la página de error como una ruta común y manda al login.
 * Solo vale para ese path: mandarla en otra ruta no saltea la autorización.
 */
const NOT_FOUND_MARKER = "x-pcp-host-not-found";

/** Respuesta propia del dominio, o null si la request sigue hacia la autorización. */
export function routeByHost(request: NextRequest): NextResponse | null {
  const { nextUrl } = request;

  if (nextUrl.pathname === "/_not-found" && request.headers.get(NOT_FOUND_MARKER) === "1") {
    const headers = new Headers(request.headers);
    headers.delete(NOT_FOUND_MARKER);
    return NextResponse.next({ request: { headers } });
  }
  const decision = decideHostRoute({
    // nextUrl.host puede no reflejar el dominio pedido (por ejemplo, en local).
    host: request.headers.get("host"),
    pathname: nextUrl.pathname,
    method: request.method,
    searchParams: nextUrl.searchParams,
  });

  switch (decision.type) {
    case "continue":
      return null;
    case "redirect": {
      // El destino siempre es un dominio propio: el path se asigna sobre una URL
      // ya armada para que "//otro-sitio" no pueda cambiar el host.
      const target = new URL(originFor(decision.app));
      target.pathname = decision.pathname;
      target.search = nextUrl.search;
      return NextResponse.redirect(target, 307);
    }
    case "rewrite": {
      const target = nextUrl.clone();
      target.pathname = decision.pathname;
      return NextResponse.rewrite(target);
    }
    case "not-found": {
      const target = nextUrl.clone();
      target.pathname = "/_not-found";
      const headers = new Headers(request.headers);
      headers.set(NOT_FOUND_MARKER, "1");
      return NextResponse.rewrite(target, { status: 404, request: { headers } });
    }
    case "api-status":
      return NextResponse.json({ service: "padelcentral-api", status: "ok" }, { headers: API_HEADERS });
    case "api-not-found":
      return NextResponse.json({ error: "Not found" }, { status: 404, headers: API_HEADERS });
  }
}
