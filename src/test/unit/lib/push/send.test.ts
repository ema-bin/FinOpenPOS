import { beforeEach, describe, expect, it, vi } from "vitest";

const sendWebPush = vi.hoisted(() => vi.fn());
const store = vi.hoisted(() => ({
  subscriptions: [] as Array<Record<string, unknown>>,
  expired: [] as string[],
  deliveries: [] as Array<Record<string, unknown>>,
}));

vi.mock("@/lib/push/vapid", () => ({ vapidConfigured: () => true, loadVapidConfig: () => ({ publicKey: "a", privateKey: "b", subject: "mailto:a@b.c" }) }));
vi.mock("@/lib/push/web-push-channel", () => ({ sendWebPush }));
vi.mock("@/lib/push/store", () => ({
  listActivePushSubscriptions: async () => store.subscriptions,
  markPushSubscriptionSent: async () => undefined,
  markPushSubscriptionExpired: async (id: string) => {
    store.expired.push(id);
  },
  recordPushDelivery: async (row: Record<string, unknown>) => {
    store.deliveries.push(row);
  },
}));

import { sendNotification } from "@/lib/push/service";

beforeEach(() => {
  sendWebPush.mockReset();
  store.expired = [];
  store.deliveries = [];
  store.subscriptions = [
    { id: "s1", player_account_id: "u1", endpoint: "https://fcm.googleapis.com/a", p256dh: "p", auth: "a", status: "ACTIVE" },
    { id: "s2", player_account_id: "u1", endpoint: "https://fcm.googleapis.com/b", p256dh: "p", auth: "a", status: "ACTIVE" },
  ];
});

describe("envío Web Push", () => {
  it("registra aceptaciones parciales y no trata el 201 como lectura", async () => {
    sendWebPush
      .mockResolvedValueOnce({ status: "ACCEPTED", httpStatus: 201, errorCode: null })
      .mockResolvedValueOnce({ status: "TRANSIENT_ERROR", httpStatus: 503, errorCode: "retryable" });
    const result = await sendNotification({
      recipientUserId: "u1",
      type: "test",
      title: "PadelCentral",
      body: "Prueba",
      url: "/perfil",
    });
    expect(result.attempted).toBe(2);
    expect(result.accepted).toBe(1);
    expect(result.devices.map((item) => item.status)).toEqual(["ACCEPTED", "TRANSIENT_ERROR"]);
  });

  it("desactiva suscripciones 404/410", async () => {
    sendWebPush.mockResolvedValue({ status: "INVALID_SUBSCRIPTION", httpStatus: 410, errorCode: "gone" });
    const result = await sendNotification({
      recipientUserId: "u1",
      type: "test",
      title: "PadelCentral",
      body: "Prueba",
      subscriptionId: "s1",
    });
    expect(result.accepted).toBe(0);
    expect(store.expired).toContain("s1");
  });
});
