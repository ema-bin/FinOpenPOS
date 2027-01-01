import { sendNotification, setVapidDetails } from "web-push";
import { loadVapidConfig } from "./vapid";
import { serializePushPayload, type PushPayload } from "./payload";
import type { PushSubscriptionRecord } from "./store";

export type PushSendUrgency = "very-low" | "low" | "normal" | "high";

export type PushChannelResult = {
  status: "ACCEPTED" | "TRANSIENT_ERROR" | "PERMANENT_ERROR" | "INVALID_SUBSCRIPTION";
  httpStatus: number | null;
  errorCode: string | null;
};

let vapidReady = false;

function ensureVapid() {
  const config = loadVapidConfig();
  if (!config) {
    throw Object.assign(new Error("Las notificaciones push todavía no están configuradas."), { status: 503 });
  }
  if (!vapidReady) {
    setVapidDetails(config.subject, config.publicKey, config.privateKey);
    vapidReady = true;
  }
}

export async function sendWebPush(
  subscription: PushSubscriptionRecord,
  payload: PushPayload,
  options?: { ttlSeconds?: number; urgency?: PushSendUrgency }
): Promise<PushChannelResult> {
  ensureVapid();
  const body = serializePushPayload(payload);
  try {
    const result = await sendNotification(
      {
        endpoint: subscription.endpoint,
        keys: { p256dh: subscription.p256dh, auth: subscription.auth },
      },
      body,
      {
        TTL: options?.ttlSeconds ?? 86_400,
        urgency: options?.urgency ?? "normal",
      }
    );
    return { status: "ACCEPTED", httpStatus: result.statusCode ?? 201, errorCode: null };
  } catch (error) {
    const statusCode = typeof error === "object" && error && "statusCode" in error ? Number((error as { statusCode?: number }).statusCode) : null;
    if (statusCode === 404 || statusCode === 410) {
      return { status: "INVALID_SUBSCRIPTION", httpStatus: statusCode, errorCode: "gone" };
    }
    if (statusCode && statusCode >= 400 && statusCode < 500 && statusCode !== 429) {
      return { status: "PERMANENT_ERROR", httpStatus: statusCode, errorCode: "rejected" };
    }
    return { status: "TRANSIENT_ERROR", httpStatus: statusCode, errorCode: "retryable" };
  }
}
