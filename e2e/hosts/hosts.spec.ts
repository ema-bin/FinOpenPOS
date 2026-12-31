import { expect, test, type APIRequestContext } from "@playwright/test";
import { APP_HOSTS } from "../../src/lib/hosts/config";

/**
 * Routing por dominio contra el build local: se simula cada dominio con el
 * header Host, sin tocar producción ni seguir redirecciones.
 */
function get(request: APIRequestContext, host: string, path: string) {
  return request.get(path, { headers: { host }, maxRedirects: 0 });
}

test("cada dominio presenta su experiencia", async ({ request }) => {
  const landing = await get(request, APP_HOSTS.landing, "/");
  expect(landing.status()).toBe(200);
  expect(await landing.text()).toContain("Tu club es mucho más que una cancha.");

  const login = await get(request, APP_HOSTS.admin, "/login");
  expect(login.status()).toBe(200);
  expect(login.headers()["content-type"]).toContain("text/html");

  const root = await get(request, APP_HOSTS.player, "/");
  expect(root.status()).toBe(307);
  expect(root.headers().location).toBe(`https://${APP_HOSTS.player}/jugar`);

  const play = await get(request, APP_HOSTS.player, "/jugar");
  expect(play.status()).toBe(200);
  expect(await play.text()).toContain("/manifest.webmanifest");
});

test("los enlaces anteriores llegan a su dominio con path y query", async ({ request }) => {
  const club = await get(request, APP_HOSTS.landing, "/mi-club/turnos?fecha=2027-01-02&cancha=3");
  expect(club.status()).toBe(307);
  expect(club.headers().location).toBe(`https://${APP_HOSTS.player}/mi-club/turnos?fecha=2027-01-02&cancha=3`);

  const admin = await get(request, APP_HOSTS.player, "/admin/orders");
  expect(admin.headers().location).toBe(`https://${APP_HOSTS.admin}/admin/orders`);
});

test("el dominio de API nunca responde interfaz ni redirige", async ({ request }) => {
  const root = await get(request, APP_HOSTS.api, "/");
  expect(await root.json()).toEqual({ service: "padelcentral-api", status: "ok" });

  for (const path of ["/login", "/admin", "/jugar", "/home", "/offline.html", "/sw.js", "/manifest.webmanifest"]) {
    const response = await get(request, APP_HOSTS.api, path);
    expect(response.status(), path).toBe(404);
    expect(response.headers()["content-type"], path).toContain("application/json");
  }

  expect((await get(request, APP_HOSTS.api, "/api/orders")).status()).toBe(401);
  // Sin token de verificación el webhook rechaza, pero responde él: no hay redirección.
  expect((await get(request, APP_HOSTS.api, "/api/webhooks/whatsapp")).status()).toBe(403);
});

test("los archivos de la PWA siguen disponibles en los dominios de páginas", async ({ request }) => {
  for (const host of [APP_HOSTS.player, APP_HOSTS.landing]) {
    for (const path of ["/sw.js", "/manifest.webmanifest", "/offline.html"]) {
      expect((await get(request, host, path)).status(), `${host}${path}`).toBe(200);
    }
  }
});

test("una ruta inexistente muestra el 404", async ({ request }) => {
  for (const host of [APP_HOSTS.landing, APP_HOSTS.player]) {
    const response = await get(request, host, "/dashboard/x/y");
    expect(response.status()).toBe(404);
    expect(response.headers()["content-type"]).toContain("text/html");
  }
});

test("sin dominio de producción todo sigue en el mismo origen", async ({ request }) => {
  for (const path of ["/home", "/login", "/jugar"]) {
    expect((await request.get(path, { maxRedirects: 0 })).status(), path).toBe(200);
  }
  const root = await request.get("/", { maxRedirects: 0 });
  expect(root.status()).toBe(307);
  expect(root.headers().location).toMatch(/\/login$/);
  expect(root.headers().location).not.toContain("padelcentral.com.ar");
});
