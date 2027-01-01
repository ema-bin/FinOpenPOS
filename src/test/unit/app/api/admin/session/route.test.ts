import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({
  user: null as null | { id: string; email?: string; user_metadata?: Record<string, unknown> },
  session: null as null | { access_token: string },
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: () => ({
    auth: {
      getUser: async () => ({ data: { user: auth.user } }),
      getSession: async () => ({ data: { session: auth.session } }),
    },
  }),
}));
vi.mock("@/lib/auth/load-role-permissions", () => ({
  loadRolePermissions: async () => ({ read: ["dashboard.view"], write: [] }),
}));

import { GET } from "@/app/api/admin/session/route";

function token(claims: Record<string, unknown>) {
  const payload = Buffer.from(JSON.stringify(claims)).toString("base64url");
  return `x.${payload}.x`;
}

describe("GET /api/admin/session", () => {
  beforeEach(() => {
    auth.user = null;
    auth.session = null;
  });

  it("sin sesión responde 401", async () => {
    const response = await GET();
    expect(response.status).toBe(401);
  });

  it("devuelve nombre y permisos sin el token", async () => {
    auth.user = { id: "u1", email: "caja@club.test", user_metadata: { full_name: "Caja" } };
    auth.session = {
      access_token: token({
        app_role_id: 2,
        app_permissions: ["sales.operate"],
        app_read_permissions: ["dashboard.view"],
      }),
    };
    const response = await GET();
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.displayName).toBe("Caja");
    expect(body.access.write).toContain("sales.operate");
    expect(body.access.read).toContain("dashboard.view");
    expect(JSON.stringify(body)).not.toContain(auth.session.access_token);
  });
});
