import { beforeEach, describe, expect, it, vi } from "vitest";

const session = vi.hoisted(() => ({
  ok: true as boolean,
  userId: "jugador-1",
}));
const store = vi.hoisted(() => ({
  rows: [] as Array<Record<string, unknown>>,
}));
const sendTest = vi.hoisted(() => vi.fn());

vi.mock("@/lib/player-accounts/require-player", () => ({
  requirePlayerSession: async () =>
    session.ok
      ? { ok: true, user: { id: session.userId }, account: { status: "ACTIVE" } }
      : { ok: false, response: new Response(JSON.stringify({ error: "Tenés que ingresar para continuar." }), { status: 401 }) },
  playerApiError: () => new Response(JSON.stringify({ error: "No pudimos completar la operación." }), { status: 500 }),
}));
vi.mock("@/lib/player-accounts/rate-limit", () => ({ takeRateLimit: async () => true, clientIp: () => "ip" }));
vi.mock("@/lib/push/vapid", () => ({
  vapidConfigured: () => true,
  vapidPublicKey: () => "public-test-key",
}));
vi.mock("@/lib/push/service", () => ({ sendTestNotification: sendTest }));
vi.mock("@/lib/push/store", () => ({
  listOwnPushSubscriptions: async (userId: string) =>
    store.rows.filter((row) => row.player_account_id === userId).map((row) => ({ id: row.id, status: row.status })),
  upsertPushSubscription: async (userId: string, input: { endpoint: string }) => {
    const existing = store.rows.find((row) => row.endpoint === input.endpoint);
    if (existing) {
      existing.player_account_id = userId;
      existing.status = "ACTIVE";
      return { id: existing.id, status: "ACTIVE" };
    }
    const created = { id: "sub-1", player_account_id: userId, endpoint: input.endpoint, status: "ACTIVE" };
    store.rows.push(created);
    return { id: created.id, status: "ACTIVE" };
  },
  findOwnPushSubscription: async (userId: string, id: string) =>
    store.rows.find((row) => row.id === id && row.player_account_id === userId) ?? null,
  revokePushSubscription: async (userId: string, id: string) => {
    const row = store.rows.find((item) => item.id === id && item.player_account_id === userId);
    if (!row) return false;
    row.status = "REVOKED";
    return true;
  },
  findPushSubscriptionByEndpoint: async (endpoint: string) => store.rows.find((row) => row.endpoint === endpoint) ?? null,
  revokePushSubscriptionByEndpoint: async (userId: string, endpoint: string) => {
    const row = store.rows.find((item) => item.endpoint === endpoint && item.player_account_id === userId);
    if (!row) return false;
    row.status = "REVOKED";
    return true;
  },
}));

import { GET as publicKey } from "@/app/api/player/push/public-key/route";
import { GET as listSubs, POST as saveSub } from "@/app/api/player/push/subscriptions/route";
import { DELETE as deleteSub } from "@/app/api/player/push/subscriptions/[id]/route";
import { POST as testPush } from "@/app/api/player/push/test/route";

const P256DH = "B".repeat(87);
const AUTH = "A".repeat(22);
const ENDPOINT = "https://fcm.googleapis.com/fcm/send/abc123";

const jsonReq = (body: unknown) =>
  new Request("http://localhost/api", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

beforeEach(() => {
  session.ok = true;
  session.userId = "jugador-1";
  store.rows = [];
  sendTest.mockReset();
  sendTest.mockResolvedValue({ accepted: 1, attempted: 1, devices: [] });
});

describe("API de push", () => {
  it("expone solo la clave pública", async () => {
    const response = await publicKey();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ publicKey: "public-test-key" });
  });

  it("rechaza el registro sin sesión", async () => {
    session.ok = false;
    const response = await saveSub(jsonReq({ endpoint: ENDPOINT, keys: { p256dh: P256DH, auth: AUTH } }));
    expect(response.status).toBe(401);
  });

  it("registra de forma idempotente y no usa un userId del cliente", async () => {
    const body = { endpoint: ENDPOINT, keys: { p256dh: P256DH, auth: AUTH }, userId: "otro" };
    expect((await saveSub(jsonReq(body))).status).toBe(200);
    expect((await saveSub(jsonReq(body))).status).toBe(200);
    expect(store.rows).toHaveLength(1);
    expect(store.rows[0]?.player_account_id).toBe("jugador-1");
  });

  it("rechaza endpoints SSRF", async () => {
    const response = await saveSub(jsonReq({ endpoint: "https://127.0.0.1/steal", keys: { p256dh: P256DH, auth: AUTH } }));
    expect(response.status).toBe(400);
  });

  it("lista solo las propias y no borra las ajenas", async () => {
    store.rows = [
      { id: "mia", player_account_id: "jugador-1", endpoint: ENDPOINT, status: "ACTIVE" },
      { id: "ajena", player_account_id: "otro", endpoint: "https://web.push.apple.com/x", status: "ACTIVE" },
    ];
    const listed = await listSubs();
    expect((await listed.json()).subscriptions).toEqual([{ id: "mia", status: "ACTIVE" }]);
    const deleted = await deleteSub(new Request("http://localhost/api"), { params: { id: "ajena" } });
    expect(deleted.status).toBe(404);
  });

  it("la prueba solo sale al dispositivo del usuario autenticado", async () => {
    store.rows = [{ id: "mia", player_account_id: "jugador-1", endpoint: ENDPOINT, status: "ACTIVE" }];
    const ok = await testPush(jsonReq({ endpoint: ENDPOINT, title: "hack", userId: "otro" }));
    expect(ok.status).toBe(200);
    expect(sendTest).toHaveBeenCalledWith("jugador-1", "mia");

    store.rows = [{ id: "ajena", player_account_id: "otro", endpoint: ENDPOINT, status: "ACTIVE" }];
    const denied = await testPush(jsonReq({ endpoint: ENDPOINT }));
    expect(denied.status).toBe(409);
  });
});
