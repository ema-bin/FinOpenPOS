import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({
  getUser: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: () => ({ auth: { getUser: auth.getUser } }),
}));

import { createRepositories } from "@/lib/repository-factory";

describe("createRepositories", () => {
  beforeEach(() => {
    auth.getUser.mockReset();
  });

  it("sin usuario lanza Unauthorized", async () => {
    auth.getUser.mockResolvedValue({ data: { user: null }, error: null });
    await expect(createRepositories()).rejects.toThrow("Unauthorized");
  });

  it("un JWT inválido lanza Unauthorized, no el mensaje de Auth", async () => {
    const error = Object.assign(new Error("invalid JWT: unable to parse or verify signature, token is malformed"), {
      status: 403,
      name: "AuthApiError",
    });
    auth.getUser.mockResolvedValue({ data: { user: null }, error });
    await expect(createRepositories()).rejects.toThrow("Unauthorized");
  });

  it("un error de conexión no se disfraza de sesión inválida", async () => {
    auth.getUser.mockRejectedValue(new Error("fetch failed"));
    await expect(createRepositories()).rejects.toThrow("fetch failed");
  }, 10_000);
});
