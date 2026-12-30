/**
 * Código del service worker de jugadores, como texto para servir desde
 * /sw.js. Propio y sin dependencias: solo cachea assets estáticos versionados
 * y nunca respuestas de API ni documentos.
 *
 * El scope es "/" porque los complejos viven en la raíz (/[slug]). Para que
 * el panel administrativo quede afuera, el worker ignora todo lo que no sea
 * una ruta de jugador permitida (ver isPlayerPath).
 */
export function buildServiceWorker(version: string): string {
  return `
const VERSION = ${JSON.stringify(version)};
const STATIC_CACHE = "pwa-static-" + VERSION;
const CORE = ["/offline.html", "/meta/icon-192.png", "/meta/apple-touch-icon.png"];
const PLAYER_PREFIXES = ["/jugar", "/ingresar", "/perfil", "/mis-turnos", "/mis-complejos", "/vincular"];
const RESERVED = ["admin","api","auth","login","home","producto","privacidad","sin-acceso","tv","error","dashboard","registro","configuracion","club","clubs","turnos","informacion","torneos","ranking","clases","packs","streaming","profesores","reservas","eventos","ingresar","perfil","mis-complejos","mis-solicitudes","vincular","mis-turnos","jugar","sitemap.xml","robots.txt","favicon.ico","sw.js","manifest.webmanifest","offline.html"];

function isPlayerPath(pathname) {
  for (const prefix of PLAYER_PREFIXES) {
    if (pathname === prefix || pathname.indexOf(prefix + "/") === 0) return true;
  }
  const parts = pathname.split("/").filter(Boolean);
  if (parts.length === 0 || parts.length > 2) return false;
  if (RESERVED.indexOf(parts[0]) !== -1) return false;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(parts[0])) return false;
  if (parts.length === 1) return true;
  return parts[1] === "turnos" || parts[1] === "informacion";
}

function isStaticAsset(pathname) {
  return pathname.indexOf("/_next/static/") === 0 || pathname.indexOf("/meta/") === 0;
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => cache.addAll(CORE)).catch(() => undefined)
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== STATIC_CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const path = url.pathname;
  if (
    path.indexOf("/api/") === 0 ||
    path.indexOf("/auth/") === 0 ||
    path.indexOf("/admin") === 0 ||
    path.indexOf("/tv") === 0 ||
    path === "/login" ||
    path === "/home" || path.indexOf("/home/") === 0 ||
    path === "/producto" || path.indexOf("/producto/") === 0 ||
    path === "/privacidad" ||
    path === "/error" ||
    path === "/sin-acceso" ||
    path === "/sw.js" ||
    path === "/manifest.webmanifest"
  ) {
    return;
  }

  if (request.mode === "navigate") {
    if (!isPlayerPath(path)) return;
    event.respondWith(
      fetch(request).catch(() =>
        caches.match("/offline.html").then(
          (cached) => cached || new Response("Sin conexión. Volvé a intentarlo cuando recuperes señal.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } })
        )
      )
    );
    return;
  }

  if (isStaticAsset(path)) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(STATIC_CACHE).then((cache) => cache.put(request, copy)).catch(() => undefined);
            }
            return response;
          })
      )
    );
  }
});
`;
}
