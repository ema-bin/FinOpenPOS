import { type NextRequest } from 'next/server'
import { routeByHost } from '@/lib/hosts/middleware'
import { updateSession } from '@/lib/supabase/middleware'

export async function middleware(request: NextRequest) {
  // Primero el dominio, después la autorización: el ruteo nunca la reemplaza.
  return routeByHost(request) ?? (await updateSession(request))
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * /api entra: el middleware responde 401/403 según el permiso de la ruta.
     */
    '/((?!_next/static|_next/image|favicon.ico|sw.js|manifest.webmanifest|offline.html|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
    /*
     * Los archivos de la PWA no pasan por el middleware, salvo en el dominio de
     * API, que no los expone. Next exige literales acá: el host tiene que
     * coincidir con APP_HOSTS.api (lo verifica un test).
     */
    {
      source: '/(sw.js|manifest.webmanifest|offline.html)',
      has: [{ type: 'host', value: 'api.padelcentral.com.ar' }],
    },
  ],
}
