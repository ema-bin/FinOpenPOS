// @vitest-environment node
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({
  session: null as unknown,
  refreshed: false,
  permissions: null as unknown,
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: (_url: string, _key: string, options: { cookies: { setAll: (c: unknown[]) => void } }) => ({
    auth: {
      getSession: async () => {
        if (auth.refreshed) {
          options.cookies.setAll([{ name: "sb-x-auth-token", value: "nuevo", options: { path: "/", sameSite: "lax" } }]);
        }
        return { data: { session: auth.session } };
      },
    },
  }),
}));
vi.mock("@/lib/auth/load-role-permissions", () => ({ loadRolePermissions: async () => auth.permissions }));

import { config, middleware } from "@/middleware";
import { APP_HOSTS, originFor } from "@/lib/hosts/config";
import { API_RULES } from "@/lib/auth/route-permissions";
import { safeConfirmTarget } from "@/lib/auth/confirm-target";

const { admin: ADMIN, player: PLAYER, api: API } = APP_HOSTS;
const PREVIEW = "pcp-git-rama.vercel.app";

function run(host: string, path: string, method = "GET", headers: Record<string, string> = {}) {
  return middleware(new NextRequest(`https://${host}${path}`, { method, headers: { host, ...headers } }));
}

function sessionWith(claims: Record<string, unknown>) {
  const payload = Buffer.from(JSON.stringify(claims)).toString("base64url");
  return { access_token: `x.${payload}.x`, user: { id: "user-1" } };
}

const PLAYER_SESSION = sessionWith({ app_role_id: null, app_permissions: [], app_read_permissions: [] });
const passes = (response: Response) => response.headers.get("x-middleware-next") === "1";

beforeEach(() => {
  auth.session = null;
  auth.refreshed = false;
  auth.permissions = null;
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY", "test");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("CSRF", () => {
  beforeEach(() => {
    auth.session = PLAYER_SESSION;
  });

  it("acepta escrituras del mismo origen en producción, previews y local", async () => {
    for (const host of [ADMIN, PLAYER, PREVIEW]) {
      expect(passes(await run(host, "/api/player/bookings/cancel", "POST", { origin: `https://${host}` }))).toBe(true);
    }
    const local = await run("localhost:3000", "/api/player/bookings/cancel", "POST", { origin: "http://localhost:3000" });
    expect(passes(local)).toBe(true);
  });

  it.each([
    "https://evil.com",
    "https://padelcentral.com.ar.evil.com",
    "https://otro.padelcentral.com.ar",
    originFor("player"),
    "null",
  ])("rechaza escrituras en admin desde %s", async (origin) => {
    for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
      expect((await run(ADMIN, "/api/player/me", method, { origin })).status).toBe(403);
    }
  });

  it("sin Origin decide Sec-Fetch-Site; un cliente que no es navegador pasa", async () => {
    const path = "/api/player/bookings/cancel";
    expect((await run(ADMIN, path, "POST", { "sec-fetch-site": "cross-site" })).status).toBe(403);
    expect((await run(ADMIN, path, "POST", { "sec-fetch-site": "same-site" })).status).toBe(403);
    expect(passes(await run(ADMIN, path, "POST", { "sec-fetch-site": "same-origin" }))).toBe(true);
    expect(passes(await run(ADMIN, path, "POST"))).toBe(true);
  });

  it("no toca webhooks, Flows ni el callback de Meta", async () => {
    for (const path of ["/api/webhooks/whatsapp", "/api/whatsapp/flows/availability", "/api/meta/data-deletion"]) {
      expect(passes(await run(API, path, "POST", { origin: "https://www.facebook.com" })), path).toBe(true);
    }
  });
});

describe("CORS", () => {
  const preflight = (host: string, origin: string) =>
    run(host, "/api/public/clubs", "OPTIONS", { origin, "access-control-request-method": "GET" });

  it("api. responde el preflight solo a las aplicaciones propias", async () => {
    for (const app of ["landing", "admin", "player"] as const) {
      const response = await preflight(API, originFor(app));
      expect(response.status).toBe(204);
      expect(response.headers.get("access-control-allow-origin")).toBe(originFor(app));
      expect(response.headers.get("access-control-allow-credentials")).toBeNull();
    }
    const denied = await preflight(API, "https://evil.com");
    expect(denied.status).toBe(403);
    expect(denied.headers.get("access-control-allow-origin")).toBeNull();
  });

  it("los demás dominios no habilitan otros orígenes", async () => {
    expect((await preflight(ADMIN, originFor("player"))).status).toBe(403);
  });

  it("la respuesta y los errores llevan el origen permitido y Vary", async () => {
    const ok = await run(API, "/api/public/clubs", "GET", { origin: originFor("player") });
    const unauthorized = await run(API, "/api/orders", "GET", { origin: originFor("player") });
    expect(passes(ok)).toBe(true);
    expect(unauthorized.status).toBe(401);
    for (const response of [ok, unauthorized]) {
      expect(response.headers.get("access-control-allow-origin")).toBe(originFor("player"));
      expect(response.headers.get("vary")).toContain("Origin");
    }
    const other = await run(API, "/api/public/clubs", "GET", { origin: "https://evil.com" });
    expect(other.headers.get("access-control-allow-origin")).toBeNull();
  });

  it("un origen permitido no autoriza", async () => {
    expect((await run(API, "/api/orders", "POST", { origin: originFor("admin") })).status).toBe(401);
  });
});

describe("autorización de la API", () => {
  it("el matcher cubre /api completo, también con extensión de imagen", () => {
    expect(config.matcher).toContain("/api/:path*");
  });

  it("una sesión de jugador no entra a ninguna ruta administrativa", async () => {
    auth.session = PLAYER_SESSION;
    let checked = 0;
    for (const [pattern, methods] of Object.entries(API_RULES)) {
      for (const [method, requirement] of Object.entries(methods)) {
        if (requirement?.kind !== "anyOf") continue;
        for (const id of ["1", "1.png"]) {
          const path = pattern.replace(/\[[^\]]+\]/g, id);
          expect((await run(PLAYER, path, method)).status, `${method} ${path}`).toBe(403);
        }
        checked += 1;
      }
    }
    expect(checked).toBeGreaterThan(200);
  });

  it("si no se pueden leer los permisos, la API no deja pasar", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    auth.session = sessionWith({ sub: "user-1" });
    expect((await run(ADMIN, "/api/orders")).status).toBe(503);
    expect(passes(await run(ADMIN, "/api/player/me"))).toBe(true);
    // Las páginas siguen abriendo: sus datos los protege la API.
    expect(passes(await run(ADMIN, "/admin/orders"))).toBe(true);
  });
});

describe("cookies de sesión", () => {
  it("al renovarse llevan Secure por HTTPS y quedan en el host", async () => {
    auth.refreshed = true;
    auth.session = PLAYER_SESSION;
    const https = await run(PLAYER, "/api/player/me", "GET", { "x-forwarded-proto": "https" });
    const http = await run("localhost:3000", "/api/player/me", "GET", { "x-forwarded-proto": "http" });
    expect(https.headers.get("set-cookie")).toMatch(/Secure/i);
    expect(https.headers.get("set-cookie")).toMatch(/HttpOnly/i);
    expect(https.headers.get("set-cookie")).not.toMatch(/Domain/i);
    expect(http.headers.get("set-cookie")).not.toMatch(/Secure/i);
    expect(http.headers.get("set-cookie")).toMatch(/HttpOnly/i);
  });
});

describe("destino de /auth/confirm", () => {
  const origin = originFor("admin");

  it("conserva rutas propias y dominios propios", () => {
    expect(safeConfirmTarget("/admin?x=1", origin)).toBe("/admin?x=1");
    expect(safeConfirmTarget(null, origin)).toBe("/");
    expect(safeConfirmTarget(`${originFor("player")}/jugar`, origin)).toBe(`${originFor("player")}/jugar`);
  });

  it.each([
    "https://evil.com",
    "//evil.com",
    "/\\evil.com",
    "/.//evil.com",
    "http://admin.padelcentral.com.ar",
    "javascript:alert(1)",
  ])("descarta %s", (next) => {
    expect(safeConfirmTarget(next, origin)).toBe("/");
  });
});
