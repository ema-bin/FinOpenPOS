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
const PLAYER_PREFIXES = ["/jugar", "/ingresar", "/perfil", "/mis-turnos", "/mis-complejos", "/notificaciones", "/vincular"];
const RESERVED = ["admin","api","auth","login","home","producto","privacidad","sin-acceso","tv","error","dashboard","registro","configuracion","club","clubs","turnos","informacion","torneos","ranking","clases","packs","streaming","profesores","reservas","eventos","ingresar","perfil","mis-complejos","mis-solicitudes","vincular","mis-turnos","notificaciones","jugar","sitemap.xml","robots.txt","favicon.ico","sw.js","manifest.webmanifest","offline.html"];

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

function safeNotificationPath(value) {
  if (typeof value !== "string") return "/jugar";
  const raw = value.trim();
  if (raw.indexOf("/") !== 0 || raw.indexOf("//") === 0 || raw.indexOf("\\\\") !== -1 || raw.indexOf("://") !== -1) {
    return "/jugar";
  }
  const path = raw.split("?")[0] || raw;
  return isPlayerPath(path) ? raw : "/jugar";
}

function parsePushPayload(event) {
  const fallback = {
    title: "PadelCentral",
    body: "Tenés una novedad en PadelCentral.",
    url: "/jugar",
    tag: "pc-default",
  };
  if (!event.data) return fallback;
  try {
    const data = event.data.json();
    if (!data || typeof data !== "object") return fallback;
    return {
      title: typeof data.title === "string" && data.title.trim() ? data.title.trim().slice(0, 80) : fallback.title,
      body: typeof data.body === "string" && data.body.trim() ? data.body.trim().slice(0, 180) : fallback.body,
      url: safeNotificationPath(data.url),
      tag: typeof data.tag === "string" && data.tag.trim() ? data.tag.trim().slice(0, 64) : fallback.tag,
    };
  } catch (error) {
    return fallback;
  }
}

self.addEventListener("push", (event) => {
  const payload = parsePushPayload(event);
  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: "/meta/icon-192.png",
      badge: "/meta/icon-192.png",
      tag: payload.tag,
      renotify: true,
      data: { url: payload.url },
    }).catch(() => undefined)
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = safeNotificationPath(event.notification.data && event.notification.data.url);
  const absolute = new URL(target, self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      for (const client of windows) {
        if (client.url.indexOf(self.location.origin) === 0 && "focus" in client) {
          if ("navigate" in client) client.navigate(absolute);
          return client.focus();
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(absolute);
      return undefined;
    }).catch(() => undefined)
  );
});

self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil(Promise.resolve());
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
