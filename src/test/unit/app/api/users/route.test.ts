import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "@/app/api/users/route";
import { PATCH } from "@/app/api/users/[id]/route";
import { POST as resetPassword } from "@/app/api/users/[id]/password/route";
import { POST as setStatus } from "@/app/api/users/[id]/status/route";

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/supabase/service", () => ({ createServiceClient: vi.fn() }));
vi.mock("@/lib/auth/load-role-permissions", () => ({ loadRolePermissions: vi.fn() }));
vi.mock("@/lib/clubs/plan-limits", async () => {
  const actual = await vi.importActual<typeof import("@/lib/clubs/plan-limits")>("@/lib/clubs/plan-limits");
  return { ...actual, assertWithinPlan: vi.fn().mockResolvedValue(undefined) };
});

import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { loadRolePermissions } from "@/lib/auth/load-role-permissions";
import { assertWithinPlan, PlanLimitError } from "@/lib/clubs/plan-limits";

type Row = Record<string, unknown>;

const ROLES: Row[] = [
  { id: 1, club_id: 1, name: "Admin", is_system: true, description: null, role_permissions: [] },
  {
    id: 3,
    club_id: 1,
    name: "Cajero",
    is_system: false,
    description: null,
    role_permissions: [{ permission: "sales.operate" }, { permission: "viejo" }],
  },
  { id: 9, club_id: 2, name: "Admin", is_system: true, description: null, role_permissions: [] },
];

/** Dos complejos: 1 (admin, u2, root) y 2 (ajeno). "jugador" no tiene rol. */
const MEMBERS: Row[] = [
  { user_id: "admin", role_id: 1, club_id: 1 },
  { user_id: "u2", role_id: 3, club_id: 1 },
  { user_id: "root", role_id: 3, club_id: 1 },
  { user_id: "ajeno", role_id: 9, club_id: 2 },
];

const ACCOUNTS: Record<string, Row> = {
  admin: { id: "admin", email: "a@x.com", user_metadata: {} },
  u2: { id: "u2", email: "b@x.com", user_metadata: { name: "Beto" } },
  root: { id: "root", email: "r@x.com", user_metadata: {} },
  gestor: { id: "gestor", email: "g@x.com", user_metadata: {} },
  ajeno: { id: "ajeno", email: "otro@club.com", user_metadata: {} },
  jugador: { id: "jugador", email: "jugador@x.com", user_metadata: {} },
};

/** "gestor" tiene users.manage pero un rol común (no Admin de sistema). */
const WITH_GESTOR: Row[] = [...MEMBERS, { user_id: "gestor", role_id: 3, club_id: 1 }];

function fakeService(overrides: { platformAdmins?: Row[]; members?: Row[]; createUser?: unknown } = {}) {
  const tables: Record<string, Row[]> = {
    roles: ROLES,
    user_roles: overrides.members ?? MEMBERS,
    platform_admins: overrides.platformAdmins ?? [{ user_id: "root" }],
  };
  const upsert = vi.fn().mockResolvedValue({ error: null });
  const insert = vi.fn().mockResolvedValue({ error: null });
  const updateUserById = vi.fn().mockResolvedValue({ data: {}, error: null });
  const createUser =
    overrides.createUser ?? vi.fn().mockResolvedValue({ data: { user: { id: "new-1" } }, error: null });

  const service = {
    auth: {
      admin: {
        getUserById: async (id: string) => ({ data: { user: ACCOUNTS[id] ?? null }, error: null }),
        updateUserById,
        createUser,
        deleteUser: vi.fn(),
      },
    },
    from(table: string) {
      const filters: ((row: Row) => boolean)[] = [];
      const rows = () => tables[table].filter((row) => filters.every((filter) => filter(row)));
      const query = {
        select: () => query,
        order: () => query,
        eq: (column: string, value: unknown) => {
          filters.push((row) => row[column] === value);
          return query;
        },
        in: (column: string, values: unknown[]) => {
          filters.push((row) => values.includes(row[column]));
          return query;
        },
        maybeSingle: async () => ({ data: rows()[0] ?? null, error: null }),
        then: (resolve: (value: unknown) => unknown) => resolve({ data: rows(), error: null }),
        upsert,
        insert,
      };
      return query;
    },
  };
  vi.mocked(createServiceClient).mockReturnValue(service as never);
  return { upsert, insert, updateUserById, createUser };
}

function asUser(id: string | null, permissions: string[] | null) {
  vi.mocked(createClient).mockReturnValue({
    auth: {
      getUser: vi.fn().mockResolvedValue({ data: { user: id ? { id } : null } }),
    },
  } as never);
  vi.mocked(loadRolePermissions).mockResolvedValue(permissions as never);
}

const send = (method: string, body: unknown) =>
  new Request("http://localhost/api/users", { method, body: JSON.stringify(body) });

const patchRole = (id: string, roleId: number) => PATCH(send("PATCH", { roleId }), { params: { id } });
const password = (id: string) => resetPassword(send("POST", { password: "temporaria" }), { params: { id } });
const status = (id: string, active = false) => setStatus(send("POST", { active }), { params: { id } });

describe("/api/users", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    asUser("admin", ["users.manage"]);
  });

  it("GET 401 sin sesión", async () => {
    asUser(null, null);
    expect((await GET()).status).toBe(401);
  });

  it("GET 403 sin users.manage", async () => {
    asUser("cajero", ["sales.operate"]);
    expect((await GET()).status).toBe(403);
  });

  it("GET junta los usuarios y roles del complejo, sin los de otro ni jugadores", async () => {
    fakeService();
    const res = await GET();
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.currentUserId).toBe("admin");
    expect(json.users.map((u: { email: string }) => u.email)).toEqual(["a@x.com", "b@x.com", "r@x.com"]);
    expect(json.users[1]).toMatchObject({ email: "b@x.com", name: "Beto", role_id: 3 });
    expect(json.roles.map((r: { id: number }) => r.id)).toEqual([1, 3]);
    expect(json.roles[1].permissions).toEqual([{ permission: "sales.operate", access: "write" }]);
  });

  it("PATCH 400 si el admin se saca el rol a sí mismo siendo el único", async () => {
    const { upsert } = fakeService();
    expect((await patchRole("admin", 3)).status).toBe(400);
    expect(upsert).not.toHaveBeenCalled();
  });

  it("PATCH guarda el rol de otra persona del complejo", async () => {
    const { upsert } = fakeService();
    expect((await patchRole("u2", 1)).status).toBe(200);
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({ user_id: "u2", role_id: 1, club_id: 1, assigned_by: "admin" }),
      { onConflict: "user_id" }
    );
  });

  it("PATCH no asigna un rol de otro complejo", async () => {
    const { upsert } = fakeService();
    expect((await patchRole("u2", 9)).status).toBe(404);
    expect(upsert).not.toHaveBeenCalled();
  });

  it.each(["ajeno", "jugador", "no-existe"])("no toca la cuenta %s, que no es del complejo", async (id) => {
    const { upsert, updateUserById } = fakeService();
    expect((await patchRole(id, 3)).status).toBe(404);
    expect((await password(id)).status).toBe(404);
    expect((await status(id)).status).toBe(404);
    expect(upsert).not.toHaveBeenCalled();
    expect(updateUserById).not.toHaveBeenCalled();
  });

  it("un admin del complejo no toma la cuenta de un administrador de la plataforma", async () => {
    const { upsert, updateUserById } = fakeService();
    expect((await patchRole("root", 1)).status).toBe(403);
    expect((await password("root")).status).toBe(403);
    expect((await status("root")).status).toBe(403);
    expect(upsert).not.toHaveBeenCalled();
    expect(updateUserById).not.toHaveBeenCalled();
  });

  it("otro administrador de la plataforma sí puede; el de solo WhatsApp no", async () => {
    const { updateUserById } = fakeService({ platformAdmins: [{ user_id: "root" }, { user_id: "admin", scope: "full" }] });
    expect((await password("root")).status).toBe(200);
    expect(updateUserById).toHaveBeenCalledTimes(1);

    fakeService({ platformAdmins: [{ user_id: "root" }, { user_id: "admin", scope: "whatsapp" }] });
    expect((await password("root")).status).toBe(403);
  });

  it("quien tiene users.manage pero no es Admin no asigna el rol Admin ni toca cuentas Admin", async () => {
    const { upsert, updateUserById, createUser } = fakeService({ members: WITH_GESTOR });
    asUser("gestor", ["users.manage"]);

    expect((await patchRole("u2", 1)).status).toBe(403);
    expect((await patchRole("admin", 3)).status).toBe(403);
    expect((await password("admin")).status).toBe(403);
    expect((await status("admin", true)).status).toBe(403);
    const created = await POST(send("POST", { email: "nuevo@club.com", password: "secreto", roleId: 1 }));
    expect(created.status).toBe(403);

    expect(upsert).not.toHaveBeenCalled();
    expect(updateUserById).not.toHaveBeenCalled();
    expect(createUser).not.toHaveBeenCalled();
  });

  it("quien no es Admin sí administra cuentas y roles comunes", async () => {
    const { upsert, updateUserById } = fakeService({ members: WITH_GESTOR });
    asUser("gestor", ["users.manage"]);

    expect((await patchRole("u2", 3)).status).toBe(200);
    expect((await password("u2")).status).toBe(200);
    expect((await status("u2")).status).toBe(200);
    expect(upsert).toHaveBeenCalledTimes(1);
    expect(updateUserById).toHaveBeenCalledTimes(2);
  });

  it("un administrador de la plataforma sin rol Admin en el complejo también puede", async () => {
    const { upsert, updateUserById } = fakeService();
    asUser("root", ["users.manage"]);

    expect((await patchRole("u2", 1)).status).toBe(200);
    expect((await password("admin")).status).toBe(200);
    expect((await status("admin", true)).status).toBe(200);
    expect(upsert).toHaveBeenCalledTimes(1);
    expect(updateUserById).toHaveBeenCalledTimes(2);
  });

  it("POST /status desactiva a alguien del complejo", async () => {
    const { updateUserById } = fakeService();
    expect((await status("u2")).status).toBe(200);
    expect(updateUserById).toHaveBeenCalledWith("u2", { ban_duration: "876000h" });
  });

  it("POST /password reemplaza la contraseña", async () => {
    const { updateUserById } = fakeService();
    expect((await password("u2")).status).toBe(200);
    expect(updateUserById).toHaveBeenCalledWith("u2", { password: "temporaria" });
  });

  it("POST /password 403 sin permiso", async () => {
    asUser("cajero", ["sales.operate"]);
    expect((await password("u2")).status).toBe(403);
  });

  it("POST 400 con email inválido", async () => {
    const res = await POST(send("POST", { email: "no-es-mail", password: "123456", roleId: 3 }));
    expect(res.status).toBe(400);
    expect(createServiceClient).not.toHaveBeenCalled();
  });

  it("POST crea el usuario, confirma el email y le asigna el rol", async () => {
    const { insert, createUser } = fakeService();
    const res = await POST(send("POST", { email: "Nuevo@Club.com", password: "secreto", name: "Nuevo", roleId: 3 }));

    expect(res.status).toBe(201);
    expect(createUser).toHaveBeenCalledWith({
      email: "nuevo@club.com",
      password: "secreto",
      email_confirm: true,
      user_metadata: { full_name: "Nuevo" },
    });
    expect(insert).toHaveBeenCalledWith({ user_id: "new-1", role_id: 3, club_id: 1, assigned_by: "admin" });
    expect(assertWithinPlan).toHaveBeenCalledWith(expect.anything(), 1, "users", 1);
  });

  it("POST no crea usuarios con un rol de otro complejo", async () => {
    const { createUser } = fakeService();
    const res = await POST(send("POST", { email: "nuevo@club.com", password: "secreto", roleId: 9 }));
    expect(res.status).toBe(404);
    expect(createUser).not.toHaveBeenCalled();
  });

  it("POST 403 cuando el plan no permite otro usuario", async () => {
    const { createUser } = fakeService();
    vi.mocked(assertWithinPlan).mockRejectedValueOnce(new PlanLimitError("Tu plan Trial permite configurar hasta 2 usuarios."));
    const res = await POST(send("POST", { email: "nuevo@club.com", password: "secreto", roleId: 3 }));
    expect(res.status).toBe(403);
    expect(createUser).not.toHaveBeenCalled();
  });

  it("POST 409 si el email ya existe", async () => {
    fakeService({
      createUser: vi.fn().mockResolvedValue({
        data: { user: null },
        error: { message: "A user with this email address has already been registered" },
      }),
    });
    const res = await POST(send("POST", { email: "a@x.com", password: "123456", roleId: 3 }));
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ error: "Ya existe un usuario con ese email" });
  });
});
