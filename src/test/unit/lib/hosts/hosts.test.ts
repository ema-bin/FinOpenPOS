// @vitest-environment node
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ session: null as unknown }));

vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({
    auth: { getSession: async () => ({ data: { session: auth.session } }) },
  }),
}));

import { config, middleware } from "@/middleware";
import { APP_HOSTS, appForHost, playerOriginFrom } from "@/lib/hosts/config";
import { decideHostRoute, pathOwner } from "@/lib/hosts/routing";
import { FULL_ACCESS } from "@/lib/auth/permissions";
import { invitationPublicUrl } from "@/lib/player-accounts/invitations";
import { publicClubUrl } from "@/lib/public-portal/site";

const { landing: LANDING, admin: ADMIN, player: PLAYER, api: API } = APP_HOSTS;
const PAGE_HOSTS = [LANDING, ADMIN, PLAYER];
const FULL_CLAIMS = {
  app_role_id: "rol-administrador",
  app_is_system: true,
  app_permissions: FULL_ACCESS.write,
  app_read_permissions: FULL_ACCESS.read,
};
const EMPTY_CLAIMS = { app_role_id: null, app_permissions: [], app_read_permissions: [] };
const NEUTRAL_HOSTS = ["localhost:3000", "127.0.0.1:3100", "pcp-git-split-domains-pcp.vercel.app"];

function run(host: string, path: string, method = "GET") {
  const request = new NextRequest(`https://${host}${path}`, { method, headers: { host } });
  return middleware(request);
}

function sessionWith(claims: Record<string, unknown>) {
  const payload = Buffer.from(JSON.stringify(claims)).toString("base64url");
  return { access_token: `x.${payload}.x`, user: { id: "user-1" } };
}

const location = (response: Response) => response.headers.get("location");
const rewritten = (response: Response) => {
  const value = response.headers.get("x-middleware-rewrite");
  return value ? new URL(value).pathname : null;
};
const passes = (response: Response) => response.headers.get("x-middleware-next") === "1";

beforeEach(() => {
  auth.session = null;
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY", "test");
});

afterEach(() => vi.unstubAllEnvs());

describe("configuración de dominios", () => {
  it("reconoce los dominios sin importar mayúsculas, puerto o www", () => {
    expect(appForHost("ADMIN.padelcentral.com.ar:443")).toBe("admin");
    expect(appForHost("www.padelcentral.com.ar")).toBe("landing");
    expect(appForHost("padelcentral.com.ar.")).toBe("landing");
  });

  it("no reconoce hosts parecidos ni ajenos", () => {
    for (const host of [...NEUTRAL_HOSTS, "padelcentral.com.ar.evil.com", "evilpadelcentral.com.ar", "", null]) {
      expect(appForHost(host)).toBeNull();
    }
  });

  it("los links de jugadores salen con app. en producción y sin cambios en local", () => {
    expect(playerOriginFrom("https://padelcentral.com.ar/")).toBe("https://app.padelcentral.com.ar");
    expect(playerOriginFrom("https://admin.padelcentral.com.ar")).toBe("https://app.padelcentral.com.ar");
    expect(playerOriginFrom("http://localhost:3000")).toBe("http://localhost:3000");
    expect(playerOriginFrom("")).toBe("");

    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://padelcentral.com.ar");
    expect(publicClubUrl("mi-club", "turnos")).toBe("https://app.padelcentral.com.ar/mi-club/turnos");
    expect(invitationPublicUrl("tok", "IN_PERSON_QR")).toBe("https://app.padelcentral.com.ar/vincular/qr/tok");
  });

  it("el literal del matcher coincide con el dominio de API", () => {
    const conditional = config.matcher.find((entry) => typeof entry === "object");
    expect(conditional).toMatchObject({ has: [{ type: "host", value: API }] });
  });
});

describe("clasificación de rutas", () => {
  it.each([
    ["/home", "landing"],
    ["/privacidad", "landing"],
    ["/admin/orders", "admin"],
    ["/login", "admin"],
    ["/auth/confirm", "admin"],
    ["/jugar", "player"],
    ["/mis-turnos", "player"],
    ["/notificaciones", "player"],
    ["/vincular/qr/abc", "player"],
    ["/mi-club/turnos", "player"],
    ["/auth/callback", "shared"],
    ["/tv/abc", "shared"],
    ["/api/orders", "shared"],
    ["/administracion", "player"],
    ["/dashboard", "unknown"],
    ["/%61dmin", "unknown"],
    ["/_not-found", "shared"],
  ])("%s → %s", (path, owner) => {
    expect(pathOwner(path)).toBe(owner);
  });
});

describe("raíz de cada dominio", () => {
  it("landing sin cambiar la URL", async () => {
    expect(rewritten(await run(LANDING, "/"))).toBe("/home");
  });

  it("admin sin sesión va a su login; con sesión sigue a la aplicación", async () => {
    expect(location(await run(ADMIN, "/"))).toBe(`https://${ADMIN}/login`);
    auth.session = sessionWith(FULL_CLAIMS);
    expect(passes(await run(ADMIN, "/"))).toBe(true);
  });

  it("app abre la búsqueda de complejos", async () => {
    expect(location(await run(PLAYER, "/"))).toBe(`https://${PLAYER}/jugar`);
  });

  it("api responde JSON", async () => {
    const response = await run(API, "/");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ service: "padelcentral-api", status: "ok" });
  });
});

describe("separación y enlaces anteriores", () => {
  it.each([
    [LANDING, "/jugar", PLAYER],
    [LANDING, "/mi-club/turnos?fecha=2027-01-02&cancha=3", PLAYER],
    [LANDING, "/vincular/token-1", PLAYER],
    [LANDING, "/vincular/qr/token-1", PLAYER],
    [LANDING, "/admin/orders?status=open", ADMIN],
    [LANDING, "/login", ADMIN],
    [LANDING, "/auth/confirm?token_hash=x&type=invite", ADMIN],
    [ADMIN, "/jugar", PLAYER],
    [ADMIN, "/home", LANDING],
    [PLAYER, "/admin", ADMIN],
    [PLAYER, "/home", LANDING],
    [PLAYER, "/privacidad", LANDING],
  ])("%s%s → %s", async (host, path, target) => {
    const response = await run(host, path);
    expect(response.status).toBe(307);
    expect(location(response)).toBe(`https://${target}${path}`);
  });

  it("no redirige pantallas ni el retorno de OAuth", async () => {
    for (const host of PAGE_HOSTS) {
      expect(passes(await run(host, "/tv/token-1"))).toBe(true);
      expect(passes(await run(host, "/auth/callback?code=x"))).toBe(true);
    }
  });

  it("la vista previa queda en admin, donde está la sesión", async () => {
    expect(passes(await run(ADMIN, "/mi-club?preview=1"))).toBe(true);
    expect(location(await run(LANDING, "/mi-club?preview=1"))).toBe(`https://${ADMIN}/mi-club?preview=1`);
    expect(location(await run(ADMIN, "/perfil?preview=1"))).toBe(`https://${PLAYER}/perfil?preview=1`);
  });

  it("la reescritura interna al 404 no pasa por el login, pero pedirla directo sí", async () => {
    const marked = new NextRequest(`https://${LANDING}/_not-found`, {
      headers: { host: LANDING, "x-pcp-host-not-found": "1" },
    });
    expect(passes(await middleware(marked))).toBe(true);
    expect(location(await run(LANDING, "/_not-found"))).toBe(`https://${LANDING}/login`);
    // La marca en otra ruta no saltea la autorización.
    const spoofed = new NextRequest(`https://${ADMIN}/admin/users`, {
      headers: { host: ADMIN, "x-pcp-host-not-found": "1" },
    });
    expect(location(await middleware(spoofed))).toBe(`https://${ADMIN}/login`);
  });

  it("una ruta inexistente da 404 y no lleva al login administrativo", async () => {
    for (const host of [LANDING, PLAYER]) {
      const response = await run(host, "/dashboard/x/y");
      expect(response.status).toBe(404);
      expect(location(response)).toBeNull();
    }
  });

  it("no permite salir hacia otro dominio", async () => {
    for (const host of PAGE_HOSTS) {
      for (const path of ["//evil.com", "//evil.com/admin", "/\\evil.com", "/admin//evil.com"]) {
        const target = location(await run(host, path));
        if (target) expect(Object.values(APP_HOSTS)).toContain(new URL(target).hostname);
      }
    }
  });
});

describe("dominio de API", () => {
  it.each(["/login", "/admin", "/jugar", "/home", "/mi-club", "/tv/x", "/sw.js", "/offline.html", "/apifoo"])(
    "%s responde 404 JSON",
    async (path) => {
      const response = await run(API, path);
      expect(response.status).toBe(404);
      expect(response.headers.get("content-type")).toContain("application/json");
      expect(location(response)).toBeNull();
    }
  );

  it("tampoco renderiza páginas con otros métodos", async () => {
    expect((await run(API, "/login", "POST")).status).toBe(404);
  });
});

describe("la API se comporta igual en todos los dominios", () => {
  const hosts = [...Object.values(APP_HOSTS), ...NEUTRAL_HOSTS];

  it("webhooks, crons y rutas públicas pasan sin redirección", async () => {
    for (const host of hosts) {
      expect(passes(await run(host, "/api/webhooks/whatsapp", "POST"))).toBe(true);
      expect(passes(await run(host, "/api/public/clubs"))).toBe(true);
      expect(passes(await run(host, "/api/cron/daily-sales-closure"))).toBe(true);
    }
  });

  it("sin sesión sigue siendo 401 JSON", async () => {
    for (const host of hosts) {
      const response = await run(host, "/api/orders");
      expect(response.status).toBe(401);
      expect(location(response)).toBeNull();
    }
  });
});

describe("el dominio no reemplaza la autorización", () => {
  it("estar en admin no da acceso sin sesión", async () => {
    expect(location(await run(ADMIN, "/admin/users"))).toBe(`https://${ADMIN}/login`);
  });

  it("una cuenta sin permisos sigue bloqueada en admin y en la API", async () => {
    auth.session = sessionWith(EMPTY_CLAIMS);

    const page = await run(ADMIN, "/admin/users");
    const api = await run(API, "/api/users");
    expect(location(page)).toBe(`https://${ADMIN}/sin-acceso`);
    expect(api.status).toBe(403);
  });

  it("las cuentas de jugador siguen pidiendo ingreso", async () => {
    expect(location(await run(PLAYER, "/perfil"))).toBe(`https://${PLAYER}/ingresar?next=%2Fperfil`);
    expect(location(await run(PLAYER, "/notificaciones"))).toBe(`https://${PLAYER}/ingresar?next=%2Fnotificaciones`);
  });

  it("los POST a páginas de otra aplicación también pasan por la autorización", async () => {
    expect(location(await run(LANDING, "/admin/users", "POST"))).toBe(`https://${LANDING}/login`);
  });
});

describe("localhost y previews", () => {
  it("conservan todas las rutas en el mismo origen", () => {
    for (const host of NEUTRAL_HOSTS) {
      for (const pathname of ["/", "/home", "/admin", "/login", "/jugar", "/mi-club", "/dashboard", "/api/orders"]) {
        const decision = decideHostRoute({ host, pathname, method: "GET", searchParams: new URLSearchParams() });
        expect(decision.type).toBe("continue");
      }
    }
  });
});

describe("loops de redirección", () => {
  const paths = [
    "/", "/home", "/privacidad", "/admin", "/admin/users", "/login", "/sin-acceso", "/error", "/auth/confirm",
    "/jugar", "/ingresar", "/perfil", "/mis-turnos", "/notificaciones", "/vincular/x", "/mi-club", "/mi-club/turnos",
    "/mi-club?preview=1", "/tv/x", "/dashboard", "/a/b/c", "/api/orders",
  ];

  it.each([
    ["sin sesión", null],
    ["con acceso total", FULL_CLAIMS],
    ["sin permisos", EMPTY_CLAIMS],
  ])("ninguna ruta repite una URL (%s)", async (_label, claims) => {
    auth.session = claims ? sessionWith(claims) : null;
    for (const host of Object.values(APP_HOSTS)) {
      for (const path of paths) {
        const visited = new Set<string>();
        let url: string | null = `https://${host}${path}`;
        while (url) {
          expect(visited.has(url), `loop en ${host}${path}: ${[...visited].join(" → ")}`).toBe(false);
          visited.add(url);
          const { host: nextHost, pathname, search } = new URL(url) as URL;
          url = location(await run(nextHost, pathname + search));
        }
        expect(visited.size, `${host}${path}`).toBeLessThanOrEqual(3);
      }
    }
  });
});
