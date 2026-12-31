import { type NextRequest } from 'next/server'
import { guardApiOrigin, withCors } from '@/lib/hosts/api-origin'
import { routeByHost } from '@/lib/hosts/middleware'
import { updateSession } from '@/lib/supabase/middleware'

export async function middleware(request: NextRequest) {
  // Primero el dominio y el origen, después la autorización: ninguno la reemplaza.
  const response = routeByHost(request) ?? guardApiOrigin(request) ?? (await updateSession(request))
  return withCors(request, response)
}

export const config = {
  matcher: [
    /*
     * Toda la API, sin excepciones: la regla siguiente excluye extensiones de
     * imagen y /api/x/1.png llegaría al handler sin control de permisos.
     */
    '/api/:path*',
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
