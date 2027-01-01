import { loadEnvConfig } from "@next/env";
import { expect, test, type APIRequestContext } from "@playwright/test";
import { API_RULES } from "../../src/lib/auth/route-permissions";
import { APP_HOSTS, originFor } from "../../src/lib/hosts/config";

/**
 * Seguridad de la API contra el build local. No escribe datos: cada escritura
 * tiene que ser rechazada antes de llegar a la base.
 */
loadEnvConfig(process.cwd());
const projectRef = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://example.supabase.co").hostname.split(".")[0];

/** Sesión con la forma de Supabase y firma inválida. */
function forgedCookie(claims: Record<string, unknown>, expiresIn = 3600) {
  const exp = Math.floor(Date.now() / 1000) + expiresIn;
  const sub = "00000000-0000-4000-8000-000000000000";
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const session = {
    access_token: `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ sub, exp, role: "authenticated", ...claims })}.firma`,
    refresh_token: "falso",
    token_type: "bearer",
    expires_in: expiresIn,
    expires_at: exp,
    user: { id: sub, aud: "authenticated" },
  };
  return `sb-${projectRef}-auth-token=${encodeURIComponent(JSON.stringify(session))}`;
}

const PLAYER_CLAIMS = { app_role_id: null, app_club_id: null, app_permissions: [], app_read_permissions: [] };
const ADMIN_CLAIMS = { app_role_id: 1, app_is_system: true, app_club_id: 1, app_is_platform: true };

function call(request: APIRequestContext, host: string, path: string, method = "GET", headers: Record<string, string> = {}) {
  return request.fetch(path, { method, headers: { host, ...headers }, maxRedirects: 0 });
}

test("admin y app usan la API en su propio origen; sin sesión es 401", async ({ request }) => {
  for (const [host, path] of [
    [APP_HOSTS.admin, "/api/orders"],
    [APP_HOSTS.player, "/api/player/bookings"],
    [APP_HOSTS.api, "/api/player/me"],
  ]) {
    const response = await call(request, host, path);
    expect(response.status(), path).toBe(401);
    expect(response.headers()["content-type"]).toContain("application/json");
  }
  const booking = await call(request, APP_HOSTS.player, "/api/player/clubs/pcp/bookings", "POST", {
    origin: originFor("player"),
  });
  expect(booking.status()).toBe(401);
});

test("una sesión de jugador no llega a rutas administrativas, tampoco con extensión ni x-middleware-subrequest", async ({ request }) => {
  const cookie = forgedCookie(PLAYER_CLAIMS);
  for (const [method, path] of [
    ["GET", "/api/users"],
    ["GET", "/api/orders"],
    ["PATCH", "/api/orders/1.png"],
    ["PUT", "/api/court-slots/pricing/1.png"],
  ]) {
    const response = await call(request, APP_HOSTS.player, path, method, { cookie, origin: originFor("player") });
    expect(response.status(), `${method} ${path}`).toBe(403);
  }
  const bypass = await call(request, APP_HOSTS.player, "/api/orders", "GET", {
    cookie,
    "x-middleware-subrequest": "src/middleware:src/middleware:src/middleware:src/middleware:src/middleware",
  });
  expect(bypass.status()).toBe(403);
});

test("un token falsificado con permisos de admin no lee nada en ninguna ruta", async ({ request }) => {
  test.setTimeout(300_000);
  const cookie = forgedCookie(ADMIN_CLAIMS);
  const statuses: Record<string, number> = {};
  for (const [pattern, methods] of Object.entries(API_RULES)) {
    if (!methods.GET || methods.GET.kind === "public") continue;
    const path = pattern.replace(/\[[^\]]+\]/g, "1");
    statuses[path] = (await call(request, APP_HOSTS.admin, path, "GET", { cookie })).status();
  }
  expect(Object.keys(statuses).length).toBeGreaterThan(80);
  const byStatus: Record<number, string[]> = {};
  for (const [path, status] of Object.entries(statuses)) (byStatus[status] ??= []).push(path);
  console.log("token falsificado:", JSON.stringify(byStatus));
  expect(Object.entries(statuses).filter(([, status]) => status < 400)).toEqual([]);
  expect(Object.entries(statuses).filter(([, status]) => status === 500)).toEqual([]);
  expect(statuses["/api/users"]).toBe(401);
  expect(statuses["/api/orders"]).toBe(401);
  expect(statuses["/api/players"]).toBe(401);
});

test("una sesión vencida que no se puede renovar es 401", async ({ request }) => {
  const cookie = forgedCookie(ADMIN_CLAIMS, -3600);
  expect((await call(request, APP_HOSTS.admin, "/api/orders", "GET", { cookie })).status()).toBe(401);
});

test("logout borra la cookie solo en su host", async ({ request }) => {
  const response = await call(request, APP_HOSTS.player, "/api/player/auth/logout", "POST", {
    cookie: forgedCookie(PLAYER_CLAIMS),
    origin: originFor("player"),
  });
  expect(response.status()).toBe(200);
  const cleared = response
    .headersArray()
    .filter((header) => header.name.toLowerCase() === "set-cookie" && header.value.startsWith(`sb-${projectRef}-auth-token=;`));
  expect(cleared.length).toBeGreaterThan(0);
  expect(cleared[0].value).toMatch(/Max-Age=0/i);
  expect(cleared[0].value).not.toMatch(/Domain=/i);
});

test("CSRF y CORS", async ({ request }) => {
  const cookie = forgedCookie(PLAYER_CLAIMS);
  const forged = await call(request, APP_HOSTS.player, "/api/player/bookings/cancel", "POST", {
    cookie,
    origin: "https://evil.com",
  });
  expect(forged.status()).toBe(403);
  expect(await forged.json()).toEqual({ error: "Origen no permitido" });

  const preflight = (origin: string) =>
    call(request, APP_HOSTS.api, "/api/public/clubs", "OPTIONS", { origin, "access-control-request-method": "GET" });
  const allowed = await preflight(originFor("player"));
  expect(allowed.status()).toBe(204);
  expect(allowed.headers()["access-control-allow-origin"]).toBe(originFor("player"));
  expect((await preflight("https://evil.com")).status()).toBe(403);
});

test("webhooks y crons responden ellos mismos y exigen su secreto", async ({ request }) => {
  const webhook = await call(request, APP_HOSTS.api, "/api/webhooks/whatsapp", "POST");
  // 403 = firma inválida; 500 = falta WHATSAPP_APP_SECRET en este entorno.
  expect([403, 500]).toContain(webhook.status());
  expect(await webhook.json()).not.toEqual({ error: "Origen no permitido" });
  expect((await call(request, APP_HOSTS.api, "/api/cron/settlement-import")).status()).toBe(401);
});

test("headers de seguridad; las pantallas se pueden embeber", async ({ request }) => {
  const login = (await call(request, APP_HOSTS.admin, "/login")).headers();
  expect(login["content-security-policy"]).toContain("frame-ancestors 'self'");
  expect(login["x-frame-options"]).toBe("SAMEORIGIN");
  expect(login["x-content-type-options"]).toBe("nosniff");

  const tv = (await call(request, APP_HOSTS.admin, "/tv/token-inexistente")).headers();
  expect(tv["content-security-policy"]).not.toContain("frame-ancestors");
  expect(tv["x-frame-options"]).toBeUndefined();
});

test("las páginas cargan sin violaciones de CSP", async ({ page }) => {
  const violations: string[] = [];
  page.on("console", (message) => {
    if (/Content Security Policy/i.test(message.text())) violations.push(message.text());
  });
  for (const path of ["/home", "/login", "/jugar", "/ingresar"]) {
    await page.goto(path, { waitUntil: "load" });
    await expect(page.locator("body")).toBeVisible();
  }
  // El formulario responde: React hidrató con la política activa.
  await page.goto("/login");
  await page.getByLabel("Correo electrónico").fill("nadie@example.com");
  await expect(page.getByRole("button", { name: "Iniciar sesión" })).toBeEnabled();
  expect(violations).toEqual([]);
});
