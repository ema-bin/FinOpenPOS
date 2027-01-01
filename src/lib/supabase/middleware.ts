import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import type { CookieOptions } from "@supabase/ssr";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { EMPTY_ACCESS, FULL_ACCESS, type EffectiveAccess } from "@/lib/auth/permissions";
import { loadRolePermissions } from "@/lib/auth/load-role-permissions";
import { decideApiAccess, restrictWhatsAppPlatform } from "@/lib/auth/route-permissions";
import { platformScopeFromClaims } from "@/lib/clubs/session-club";
import { isPublicPlayerPath } from "@/lib/public-portal/slug";
import { isPlayerAccountPath } from "@/lib/player-accounts/redirects";
import { PERMISSION_DENIED_MESSAGE } from "@/lib/api-error";
import { isSecureRequest } from "@/lib/supabase/secure-cookies";
import {
  isAuthCookieName,
  SESSION_COOKIE_MAX_AGE,
  withSessionCookieOptions,
} from "@/lib/supabase/session-cookies";
import {
  decodeJwtPayload,
  permissionsFromClaims,
  redirectForPermissions,
} from "@/lib/auth/session-permissions";

/**
 * Permisos de la sesión. Viajan en el JWT (hook de Supabase), así que normalmente
 * no hay consulta a la DB. No verificamos la firma acá: getClaims/getUser pegan al
 * Auth server y el middleware, corriendo en Edge lejos de esa región, se queda sin
 * tiempo. Las rutas de API igual llaman a getUser(), que rechaza un token falso.
 * Si el token es anterior al hook, se leen de la DB; null = esa lectura falló.
 */
async function permissionsForSession(
  supabase: SupabaseClient,
  session: Session
): Promise<EffectiveAccess | null> {
  const fromToken = permissionsFromClaims(decodeJwtPayload(session.access_token));
  if (fromToken !== null) return fromToken;

  const fromDb = await loadRolePermissions(supabase, session.user.id);
  if (fromDb === null) console.error("No se pudieron leer los permisos de la sesión.");
  return fromDb;
}

function withSessionCookies(response: NextResponse, sessionResponse: NextResponse) {
  sessionResponse.cookies.getAll().forEach((cookie) => {
    response.cookies.set(cookie);
  });
  return response;
}

export async function updateSession(request: NextRequest) {
  request.headers.set("x-pcp-path", request.nextUrl.pathname);
  let supabaseResponse = NextResponse.next({
    request,
  })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY!,
    {
      cookieOptions: { httpOnly: true, sameSite: "lax", path: "/" },
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(
          cookiesToSet: Array<{
            name: string;
            value: string;
            options?: CookieOptions;
          }>
        ) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
        
          supabaseResponse = NextResponse.next({
            request,
          });
        
          const secure = isSecureRequest(request.headers);
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, withSessionCookieOptions(secure, options))
          );
        }        
      },
    }
  )

  // Use getSession (cookie/JWT, no remote Auth round-trip). Middleware runs on Edge
  // near the user (e.g. gru1 from Argentina), not in vercel.json regions (pdx1).
  // getUser() hits Supabase Auth over the network and triggers MIDDLEWARE_INVOCATION_TIMEOUT.
  const {
    data: { session },
  } = await supabase.auth.getSession()

  hardenAuthCookies(request, supabaseResponse);

  const user = session?.user
  const { pathname } = request.nextUrl

  if (pathname.startsWith("/api")) {
    const scope = user && session ? platformScopeFromClaims(decodeJwtPayload(session.access_token)) : null
    const whatsappOnly = restrictWhatsAppPlatform(pathname, request.method, scope)
    if (whatsappOnly === "forbidden") {
      return withSessionCookies(NextResponse.json({ error: "No disponible" }, { status: 404 }), supabaseResponse)
    }
    const permissions = user && session ? await permissionsForSession(supabase, session) : EMPTY_ACCESS
    const decision = decideApiAccess(pathname, request.method, Boolean(user), permissions ?? EMPTY_ACCESS)
    if (decision === "allow") return supabaseResponse
    // Muchas rutas dependen solo de este control: sin permisos confirmados no pasan.
    if (decision === "forbidden" && permissions === null) {
      return withSessionCookies(
        NextResponse.json({ error: "No pudimos verificar tus permisos. Probá de nuevo." }, { status: 503 }),
        supabaseResponse
      )
    }
    const status = decision === "unauthorized" ? 401 : 403
    const error = decision === "unauthorized" ? "Unauthorized" : PERMISSION_DENIED_MESSAGE
    return withSessionCookies(NextResponse.json({ error }, { status }), supabaseResponse)
  }

  if (
    !user &&
    !pathname.startsWith('/login') &&
    !pathname.startsWith('/auth') &&
    !pathname.startsWith('/tv') &&
    pathname !== '/home' &&
    !pathname.startsWith('/home/') &&
    pathname !== '/producto' &&
    !pathname.startsWith('/producto/') &&
    !pathname.startsWith('/privacidad') &&
    !isPublicPlayerPath(pathname)
  ) {
    const url = request.nextUrl.clone()
    if (isPlayerAccountPath(pathname)) {
      url.pathname = "/ingresar"
      url.searchParams.set("next", pathname)
      return NextResponse.redirect(url)
    }
    // no user, potentially respond by redirecting the user to the login page
    url.pathname = '/login'
    return NextResponse.redirect(url)
  }

  if (user && session) {
    const scope = platformScopeFromClaims(decodeJwtPayload(session.access_token))
    const whatsappOnly = restrictWhatsAppPlatform(pathname, request.method, scope)
    // En las páginas un error de red no deja a nadie afuera: los datos los protege la API.
    const permissions = (await permissionsForSession(supabase, session)) ?? FULL_ACCESS
    const dest = whatsappOnly === "platform" ? "/admin/platform" : redirectForPermissions(pathname, permissions)
    if (dest) {
      const url = request.nextUrl.clone()
      url.pathname = dest
      url.search = ''
      const redirectResponse = NextResponse.redirect(url)
      supabaseResponse.cookies.getAll().forEach((cookie) => {
        redirectResponse.cookies.set(cookie)
      })
      return redirectResponse
    }
  }

  // IMPORTANT: You *must* return the supabaseResponse object as it is. If you're
  // creating a new response object with NextResponse.next() make sure to:
  // 1. Pass the request in it, like so:
  //    const myNewResponse = NextResponse.next({ request })
  // 2. Copy over the cookies, like so:
  //    myNewResponse.cookies.setAll(supabaseResponse.cookies.getAll())
  // 3. Change the myNewResponse object to fit your needs, but avoid changing
  //    the cookies!
  // 4. Finally:
  //    return myNewResponse
  // If this is not done, you may be causing the browser and server to go out
  // of sync and terminate the user's session prematurely!

  return supabaseResponse
}

/** Reescribe las cookies de sesión ya emitidas para que pasen a HttpOnly. */
function hardenAuthCookies(request: NextRequest, response: NextResponse) {
  const secure = isSecureRequest(request.headers);
  for (const cookie of request.cookies.getAll()) {
    if (!isAuthCookieName(cookie.name) || !cookie.value) continue;
    response.cookies.set(
      cookie.name,
      cookie.value,
      withSessionCookieOptions(secure, { maxAge: SESSION_COOKIE_MAX_AGE })
    );
  }
  return response;
}