/**
 * Dominios de producción: única fuente de verdad de hostnames y URLs base.
 *
 * Los cuatro apuntan al mismo deployment. Cualquier otro host (localhost,
 * *.vercel.app) no pertenece a ninguna aplicación y conserva el comportamiento
 * de siempre, con todas las rutas disponibles en el mismo origen.
 */
export const APP_HOSTS = {
  landing: "padelcentral.com.ar",
  admin: "admin.padelcentral.com.ar",
  player: "app.padelcentral.com.ar",
  api: "api.padelcentral.com.ar",
} as const;

export type HostApp = keyof typeof APP_HOSTS;

export function originFor(app: HostApp): string {
  return `https://${APP_HOSTS[app]}`;
}

/** Aplicación a la que pertenece un header Host, o null si no es un dominio de producción. */
export function appForHost(host: string | null | undefined): HostApp | null {
  const hostname = (host ?? "").trim().toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "");
  if (hostname === `www.${APP_HOSTS.landing}`) return "landing";
  for (const app of Object.keys(APP_HOSTS) as HostApp[]) {
    if (APP_HOSTS[app] === hostname) return app;
  }
  return null;
}

/**
 * Origen donde viven las páginas de jugadores para un origen configurado.
 * Un dominio de producción se traduce a app.; localhost y previews quedan igual,
 * y vacío sigue siendo vacío.
 */
export function playerOriginFrom(origin: string | null | undefined): string {
  const clean = (origin ?? "").trim().replace(/\/+$/, "");
  if (!clean) return "";
  try {
    return appForHost(new URL(clean).host) ? originFor("player") : clean;
  } catch {
    return clean;
  }
}
