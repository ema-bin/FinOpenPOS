import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ user: null as unknown, tables: {} as Record<string, Record<string, unknown>[]> }));
const rpc = vi.hoisted(() => vi.fn());

vi.mock("@/lib/supabase/server", () => ({
  createClient: () => ({ auth: { getUser: async () => ({ data: { user: db.user } }) } }),
}));
vi.mock("@/lib/supabase/service", () => ({
  createServiceClient: () => ({
    rpc,
    from(table: string) {
      const filters: [string, unknown][] = [];
      const query = {
        select: () => query,
        eq: (column: string, value: unknown) => {
          filters.push([column, value]);
          return query;
        },
        maybeSingle: async () => ({
          data: (db.tables[table] ?? []).find((row) => filters.every(([c, v]) => row[c] === v)) ?? null,
          error: null,
        }),
      };
      return query;
    },
  }),
}));
vi.mock("@/lib/player-accounts/flags", () => ({
  globalPlayerAccountFlags: () => ({ accounts: true }),
  onlineBookingEnabled: () => true,
  onlineCancellationEnabled: () => true,
}));
vi.mock("@/lib/player-accounts/session", async () => ({
  ...(await vi.importActual<typeof import("@/lib/player-accounts/session")>("@/lib/player-accounts/session")),
  loadPlayerAccount: async () => ({ status: "ACTIVE", email_verified: true, phone_e164: null, phone_verified_at: null }),
}));
vi.mock("@/lib/player-accounts/club-settings", () => ({
  loadClubAccountContext: async (slug: string) => ({ clubId: slug === "uno" ? 1 : 2, slug, settings: {} }),
  loadClubAccountContextById: async (clubId: number) => ({ clubId, slug: "x", settings: {} }),
}));
vi.mock("@/lib/clubs/effective-plan", () => ({ loadEffectivePlan: async () => ({}) }));
vi.mock("@/lib/clubs/plan-limits", () => ({ readOnlyBlock: () => null }));
vi.mock("@/lib/court-reservations-flag", () => ({ isCourtReservationsEnabledServer: () => true }));
vi.mock("@/lib/player-accounts/audit", () => ({ recordPlayerBookingAudit: vi.fn() }));
vi.mock("@/lib/player-accounts/rate-limit", () => ({ takeRateLimit: async () => true, clientIp: () => "ip" }));
vi.mock("@/lib/player-accounts/links", () => ({ createSelfServiceRequest: vi.fn() }));
vi.mock("@/lib/push/booking-events", () => ({
  notifyBookingReserved: vi.fn(),
  notifyBookingCancelled: vi.fn(),
}));

import { POST as book } from "@/app/api/player/clubs/[slug]/bookings/route";
import { POST as cancel } from "@/app/api/player/bookings/cancel/route";
import { POST as link } from "@/app/api/player/clubs/[slug]/link-request/route";
import { createSelfServiceRequest } from "@/lib/player-accounts/links";

const post = (body: unknown) => new Request("http://localhost/api", { method: "POST", body: JSON.stringify(body) });

/** Campos de otra persona: el servidor tiene que ignorarlos. */
const SPOOFED = { userId: "otro", playerId: 99, firstName: "Otra", lastName: "Persona", phoneVerified: true };
const BOOKING = { slotId: 5, startTime: "20:00", endTime: "21:30", confirmationKey: "clave-123", ...SPOOFED };

function isoDateInTimeZone(timeZone: string, addDays = 0) {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date());
  const [year, month, day] = today.split("-").map(Number);
  const date = new Date(Date.UTC(year, (month || 1) - 1, (day || 1) + addDays));
  return date.toISOString().slice(0, 10);
}

beforeEach(() => {
  vi.clearAllMocks();
  db.user = { id: "jugador", user_metadata: { given_name: "Ana", family_name: "Pérez" } };
  // Vinculada solo en el complejo 1, con la ficha 10.
  db.tables = {
    player_account_links: [{ id: 1, user_id: "jugador", player_id: 10, club_id: 1, status: "ACTIVE" }],
    players: [{ id: 10, club_id: 1, first_name: "Ana", last_name: "Pérez", status: "active" }],
  };
  rpc.mockResolvedValue({ data: { ok: true, duplicate: false, slot_id: 5, player_id: 10 }, error: null });
  vi.mocked(createSelfServiceRequest).mockResolvedValue({ publicMessage: "Listo", status: "PENDING" } as never);
});

describe("reservas del jugador", () => {
  it("sin sesión válida es 401 y no toca la base", async () => {
    db.user = null;
    expect((await book(post(BOOKING), { params: { slug: "uno" } })).status).toBe(401);
    expect((await cancel(post({ ...BOOKING, clubId: 1 }))).status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("reserva y cancela con la ficha de la sesión, no con la del cuerpo", async () => {
    expect((await book(post(BOOKING), { params: { slug: "uno" } })).status).toBe(200);
    expect((await cancel(post({ ...BOOKING, clubId: 1 }))).status).toBe(200);
    for (const [index, name] of ["player_confirm_court_reservation", "player_cancel_court_reservation"].entries()) {
      expect(rpc.mock.calls[index][0]).toBe(name);
      expect(rpc.mock.calls[index][1]).toMatchObject({ p_user_id: "jugador", p_player_id: 10, p_club_id: 1 });
    }
  });

  it("en un complejo donde no está vinculada no reserva ni cancela", async () => {
    expect((await book(post(BOOKING), { params: { slug: "dos" } })).status).toBe(409);
    expect((await cancel(post({ ...BOOKING, clubId: 2 }))).status).toBe(409);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("datos incompletos son 400", async () => {
    expect((await book(post({ slotId: "x" }), { params: { slug: "uno" } })).status).toBe(400);
    expect((await cancel(post({ slotId: 5 }))).status).toBe(400);
  });

  it("libera solo el día generado del turno fijo de esta semana o la siguiente", async () => {
    db.tables.court_slots = [
      {
        id: 5,
        club_id: 1,
        reservation_source: "fixed",
        slot_date: isoDateInTimeZone("America/Argentina/Buenos_Aires", 2),
      },
    ];
    db.tables.clubs = [{ id: 1, timezone: "America/Argentina/Buenos_Aires", module_reservations: true }];
    const response = await cancel(post({ ...BOOKING, clubId: 1 }));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      message: "Se liberó este día. El turno fijo sigue para las demás semanas.",
    });
    expect(rpc).toHaveBeenCalledWith("player_cancel_court_reservation", expect.objectContaining({ p_slot_id: 5 }));
  });

  it("no cancela un día de turno fijo fuera de esta semana o la siguiente", async () => {
    db.tables.court_slots = [
      {
        id: 5,
        club_id: 1,
        reservation_source: "fixed",
        slot_date: isoDateInTimeZone("America/Argentina/Buenos_Aires", 21),
      },
    ];
    db.tables.clubs = [{ id: 1, timezone: "America/Argentina/Buenos_Aires", module_reservations: true }];
    const response = await cancel(post({ ...BOOKING, clubId: 1 }));
    expect(response.status).toBe(409);
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("vinculación con una ficha existente", () => {
  it("sin sesión es 401", async () => {
    db.user = null;
    expect((await link(post(SPOOFED), { params: { slug: "uno" } })).status).toBe(401);
    expect(createSelfServiceRequest).not.toHaveBeenCalled();
  });

  it("usa la identidad del proveedor e ignora la que manda el navegador", async () => {
    expect((await link(post(SPOOFED), { params: { slug: "uno" } })).status).toBe(200);
    expect(createSelfServiceRequest).toHaveBeenCalledWith(
      expect.objectContaining({ userId: "jugador", firstName: "Ana", lastName: "Pérez", phone: null, phoneVerified: false })
    );
  });
});
