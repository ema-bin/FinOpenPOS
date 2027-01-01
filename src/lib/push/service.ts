import { buildPushPayload, TEST_PUSH_PAYLOAD, type PushPayload } from "./payload";
import { pushLog } from "./log";
import {
  listActivePushSubscriptions,
  markPushSubscriptionExpired,
  markPushSubscriptionSent,
  recordPushDelivery,
  type PushSubscriptionRecord,
} from "./store";
import { sendWebPush, type PushChannelResult, type PushSendUrgency } from "./web-push-channel";
import { vapidConfigured } from "./vapid";

export type NotificationChannelId = "web_push";

export type NotificationSendRequest = {
  recipientUserId: string;
  type: string;
  title: string;
  body: string;
  url?: string;
  tag?: string;
  ttlSeconds?: number;
  urgency?: PushSendUrgency;
  /** Si se indica, solo se envía a esa suscripción del destinatario. */
  subscriptionId?: string;
  idempotencyKey?: string;
};

export type NotificationDeviceResult = {
  subscriptionId: string;
  status: PushChannelResult["status"];
  httpStatus: number | null;
};

export type NotificationSendResult = {
  notificationId: string;
  channel: NotificationChannelId;
  attempted: number;
  accepted: number;
  devices: NotificationDeviceResult[];
};

const recentIdempotency = new Map<string, number>();

function rememberIdempotency(key: string): boolean {
  const now = Date.now();
  Array.from(recentIdempotency.entries()).forEach(([stored, at]) => {
    if (now - at > 10 * 60_000) recentIdempotency.delete(stored);
  });
  if (recentIdempotency.has(key)) return false;
  recentIdempotency.set(key, now);
  return true;
}

/**
 * Servicio central de notificaciones. Hoy el único canal operativo es Web Push.
 * Los módulos de negocio deben llamar acá sin conocer el endpoint ni VAPID.
 */
export async function sendNotification(request: NotificationSendRequest): Promise<NotificationSendResult> {
  if (!vapidConfigured()) {
    throw Object.assign(new Error("Las notificaciones push todavía no están configuradas."), { status: 503 });
  }
  if (request.idempotencyKey && !rememberIdempotency(`${request.recipientUserId}:${request.idempotencyKey}`)) {
    return { notificationId: request.idempotencyKey, channel: "web_push", attempted: 0, accepted: 0, devices: [] };
  }

  const payload = buildPushPayload({
    id: request.idempotencyKey,
    type: request.type,
    title: request.title,
    body: request.body,
    url: request.url,
    tag: request.tag,
  });

  const subscriptions = (await listActivePushSubscriptions(request.recipientUserId)).filter((row) =>
    request.subscriptionId ? row.id === request.subscriptionId : true
  );

  pushLog("send_requested", {
    type: payload.type,
    devices: subscriptions.length,
    user: request.recipientUserId.slice(0, 8),
  });

  const devices: NotificationDeviceResult[] = [];
  for (const subscription of subscriptions) {
    const result = await deliverToSubscription(subscription, payload, request);
    devices.push({ subscriptionId: subscription.id, status: result.status, httpStatus: result.httpStatus });
  }

  const accepted = devices.filter((item) => item.status === "ACCEPTED").length;
  pushLog("send_finished", { type: payload.type, attempted: devices.length, accepted });
  return {
    notificationId: payload.id,
    channel: "web_push",
    attempted: devices.length,
    accepted,
    devices,
  };
}

async function deliverToSubscription(
  subscription: PushSubscriptionRecord,
  payload: PushPayload,
  request: NotificationSendRequest
): Promise<PushChannelResult> {
  await recordPushDelivery({
    subscriptionId: subscription.id,
    userId: subscription.player_account_id,
    notificationType: payload.type,
    notificationId: payload.id,
    status: "PENDING",
  }).catch(() => undefined);

  const result = await sendWebPush(subscription, payload, {
    ttlSeconds: request.ttlSeconds,
    urgency: request.urgency,
  });

  if (result.status === "ACCEPTED") {
    await markPushSubscriptionSent(subscription.id).catch(() => undefined);
  } else if (result.status === "INVALID_SUBSCRIPTION") {
    await markPushSubscriptionExpired(subscription.id).catch(() => undefined);
    pushLog("subscription_expired", { subscription: subscription.id.slice(0, 8) });
  } else {
    pushLog("send_error", { status: result.status, http: result.httpStatus ?? 0 });
  }

  await recordPushDelivery({
    subscriptionId: subscription.id,
    userId: subscription.player_account_id,
    notificationType: payload.type,
    notificationId: payload.id,
    status: result.status,
    httpStatus: result.httpStatus,
    errorCode: result.errorCode,
  }).catch(() => undefined);

  return result;
}

export async function sendTestNotification(userId: string, subscriptionId: string): Promise<NotificationSendResult> {
  return sendNotification({
    recipientUserId: userId,
    subscriptionId,
    type: TEST_PUSH_PAYLOAD.type,
    title: TEST_PUSH_PAYLOAD.title,
    body: TEST_PUSH_PAYLOAD.body,
    url: TEST_PUSH_PAYLOAD.url,
    tag: TEST_PUSH_PAYLOAD.tag,
    ttlSeconds: 3600,
    urgency: "high",
  });
}
