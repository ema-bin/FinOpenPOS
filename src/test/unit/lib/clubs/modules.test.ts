import { beforeEach, describe, expect, it, vi } from "vitest";

const club = vi.hoisted(() => ({
  path: "/api/orders" as string | null,
  schedule: vi.fn(),
}));

vi.mock("next/headers", () => ({
  headers: () => ({
    get: (name: string) => (name === "x-pcp-path" ? club.path : null),
  }),
}));
vi.mock("@/lib/clubs/load-club", () => ({
  loadActorClubSchedule: () => club.schedule(),
}));

import { assertRequestModule, moduleForPath } from "@/lib/clubs/modules";
import { ClubContextError } from "@/lib/clubs/actor-club";

describe("módulo de una ruta", () => {
  it("asigna cada sección a su interruptor", () => {
    expect(moduleForPath("/admin/classes")).toBe("classes");
    expect(moduleForPath("/admin/tournaments/4")).toBe("tournaments");
    expect(moduleForPath("/admin/slot-packs")).toBe("packs");
    expect(moduleForPath("/admin/orders/3")).toBe("buffet");
    expect(moduleForPath("/admin/purchases-history")).toBe("buffet");
    expect(moduleForPath("/api/admin/dashboard/sales")).toBe("buffet");
    expect(moduleForPath("/api/admin/dashboard/tournaments")).toBe("tournaments");
  });

  it("deja libres las pantallas que no dependen de un interruptor", () => {
    expect(moduleForPath("/admin")).toBeNull();
    expect(moduleForPath("/admin/court-slots")).toBeNull();
    expect(moduleForPath("/admin/club")).toBeNull();
    expect(moduleForPath("/admin/players")).toBeNull();
    expect(moduleForPath("/admin/balance")).toBeNull();
  });
});

describe("assertRequestModule", () => {
  beforeEach(() => {
    club.path = "/api/orders";
    club.schedule.mockReset();
  });

  it("deja pasar si el módulo está abierto", async () => {
    club.schedule.mockResolvedValue({ moduleBuffet: true });
    expect(await assertRequestModule()).toBeNull();
  });

  it("una sesión inválida responde 401 en vez de escaparse como 500", async () => {
    club.schedule.mockRejectedValue(new ClubContextError("Unauthorized", 401));
    const response = await assertRequestModule();
    expect(response?.status).toBe(401);
    expect(await response?.json()).toEqual({ error: "Unauthorized" });
  });

  it("un usuario sin complejo responde 403", async () => {
    club.schedule.mockRejectedValue(new ClubContextError("Tu usuario no está asignado a un complejo.", 403));
    const response = await assertRequestModule();
    expect(response?.status).toBe(403);
  });
});
