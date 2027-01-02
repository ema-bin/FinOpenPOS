import { createServiceClient } from "@/lib/supabase/service";
import type { ParsedPushSubscription } from "./subscription-input";

export type PushSubscriptionStatus = "ACTIVE" | "REVOKED" | "EXPIRED";

export type PushSubscriptionRecord = {
  id: string;
  player_account_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  status: PushSubscriptionStatus;
  platform: string | null;
  device_label: string | null;
  created_at: string;
  updated_at: string;
  last_seen_at: string;
  last_successful_send_at: string | null;
  revoked_at: string | null;
};

export type PushSubscriptionPublic = {
  id: string;
  status: PushSubscriptionStatus;
  platform: string | null;
  deviceLabel: string | null;
  createdAt: string;
  lastSeenAt: string;
  lastSuccessfulSendAt: string | null;
};

const MAX_ACTIVE_PER_USER = 20;

function toPublic(row: PushSubscriptionRecord): PushSubscriptionPublic {
  return {
    id: row.id,
    status: row.status,
    platform: row.platform,
    deviceLabel: row.device_label,
    createdAt: row.created_at,
    lastSeenAt: row.last_seen_at,
    lastSuccessfulSendAt: row.last_successful_send_at,
  };
}

export async function listOwnPushSubscriptions(userId: string): Promise<PushSubscriptionPublic[]> {
  const service = createServiceClient();
  const { data, error } = await service
    .from("player_push_subscriptions")
    .select("id, status, platform, device_label, created_at, last_seen_at, last_successful_send_at")
    .eq("player_account_id", userId)
    .order("updated_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((row) => ({
    id: row.id as string,
    status: row.status as PushSubscriptionStatus,
    platform: (row.platform as string | null) ?? null,
    deviceLabel: (row.device_label as string | null) ?? null,
    createdAt: row.created_at as string,
    lastSeenAt: row.last_seen_at as string,
    lastSuccessfulSendAt: (row.last_successful_send_at as string | null) ?? null,
  }));
}

export async function findPushSubscriptionByEndpoint(endpoint: string): Promise<PushSubscriptionRecord | null> {
  const service = createServiceClient();
  const { data, error } = await service
    .from("player_push_subscriptions")
    .select("*")
    .eq("endpoint", endpoint)
    .maybeSingle();
  if (error) throw error;
  return (data as PushSubscriptionRecord | null) ?? null;
}

export async function findOwnPushSubscription(userId: string, id: string): Promise<PushSubscriptionRecord | null> {
  const service = createServiceClient();
  const { data, error } = await service
    .from("player_push_subscriptions")
    .select("*")
    .eq("id", id)
    .eq("player_account_id", userId)
    .maybeSingle();
  if (error) throw error;
  return (data as PushSubscriptionRecord | null) ?? null;
}

export async function listActivePushSubscriptions(userId: string): Promise<PushSubscriptionRecord[]> {
  const service = createServiceClient();
  const { data, error } = await service
    .from("player_push_subscriptions")
    .select("*")
    .eq("player_account_id", userId)
    .eq("status", "ACTIVE");
  if (error) throw error;
  return (data ?? []) as PushSubscriptionRecord[];
}

export async function upsertPushSubscription(
  userId: string,
  input: ParsedPushSubscription,
  userAgent: string | null
): Promise<PushSubscriptionPublic> {
  const service = createServiceClient();
  const existing = await findPushSubscriptionByEndpoint(input.endpoint);
  const now = new Date().toISOString();

  if (!existing) {
    const active = await listActivePushSubscriptions(userId);
    if (active.length >= MAX_ACTIVE_PER_USER) {
      throw Object.assign(new Error("Llegaste al máximo de dispositivos con notificaciones."), { status: 409 });
    }
  }

  const row = {
    player_account_id: userId,
    endpoint: input.endpoint,
    p256dh: input.p256dh,
    auth: input.auth,
    status: "ACTIVE" as const,
    platform: input.platform,
    device_label: input.deviceLabel,
    user_agent: userAgent ? userAgent.slice(0, 240) : null,
    updated_at: now,
    last_seen_at: now,
    revoked_at: null,
  };

  if (existing) {
    const { data, error } = await service
      .from("player_push_subscriptions")
      .update(row)
      .eq("id", existing.id)
      .select("*")
      .single();
    if (error) throw error;
    return toPublic(data as PushSubscriptionRecord);
  }

  const { data, error } = await service.from("player_push_subscriptions").insert(row).select("*").single();
  if (error) throw error;
  return toPublic(data as PushSubscriptionRecord);
}

export async function revokePushSubscription(userId: string, id: string): Promise<boolean> {
  const service = createServiceClient();
  const now = new Date().toISOString();
  const { data, error } = await service
    .from("player_push_subscriptions")
    .update({ status: "REVOKED", revoked_at: now, updated_at: now })
    .eq("id", id)
    .eq("player_account_id", userId)
    .eq("status", "ACTIVE")
    .select("id");
  if (error) throw error;
  return Boolean(data?.length);
}

export async function revokePushSubscriptionByEndpoint(userId: string, endpoint: string): Promise<boolean> {
  const service = createServiceClient();
  const now = new Date().toISOString();
  const { data, error } = await service
    .from("player_push_subscriptions")
    .update({ status: "REVOKED", revoked_at: now, updated_at: now })
    .eq("endpoint", endpoint)
    .eq("player_account_id", userId)
    .select("id");
  if (error) throw error;
  return Boolean(data?.length);
}

export async function markPushSubscriptionExpired(id: string): Promise<void> {
  const service = createServiceClient();
  const now = new Date().toISOString();
  const { error } = await service
    .from("player_push_subscriptions")
    .update({ status: "EXPIRED", revoked_at: now, updated_at: now })
    .eq("id", id);
  if (error) throw error;
}

export async function markPushSubscriptionSent(id: string): Promise<void> {
  const service = createServiceClient();
  const now = new Date().toISOString();
  const { error } = await service
    .from("player_push_subscriptions")
    .update({ last_successful_send_at: now, last_seen_at: now, updated_at: now })
    .eq("id", id);
  if (error) throw error;
}

export async function recordPushDelivery(input: {
  subscriptionId: string | null;
  userId: string;
  notificationType: string;
  notificationId: string;
  status: "PENDING" | "ACCEPTED" | "TRANSIENT_ERROR" | "PERMANENT_ERROR" | "INVALID_SUBSCRIPTION";
  httpStatus?: number | null;
  errorCode?: string | null;
}): Promise<void> {
  const service = createServiceClient();
  const { error } = await service.from("player_push_deliveries").insert({
    subscription_id: input.subscriptionId,
    player_account_id: input.userId,
    notification_type: input.notificationType,
    notification_id: input.notificationId,
    status: input.status,
    http_status: input.httpStatus ?? null,
    error_code: input.errorCode ?? null,
  });
  if (error) throw error;
}

export async function subscriptionRegisteredForUser(userId: string, endpoint: string): Promise<boolean> {
  const row = await findPushSubscriptionByEndpoint(endpoint);
  return Boolean(row && row.player_account_id === userId && row.status === "ACTIVE");
}

export type PlayerNotificationItem = {
  id: string;
  type: string;
  title: string;
  body: string;
  url: string;
  createdAt: string;
};

/** Avisos aceptados de la cuenta, uno por notificación aunque haya varios dispositivos. */
export async function listOwnAcceptedNotifications(userId: string, limit = 30): Promise<
  Array<{ notificationId: string; type: string; createdAt: string }>
> {
  const service = createServiceClient();
  const { data, error } = await service
    .from("player_push_deliveries")
    .select("notification_id, notification_type, created_at")
    .eq("player_account_id", userId)
    .eq("status", "ACCEPTED")
    .order("created_at", { ascending: false })
    .limit(80);
  if (error) throw error;
  const seen = new Set<string>();
  const items: Array<{ notificationId: string; type: string; createdAt: string }> = [];
  for (const row of data ?? []) {
    const notificationId = typeof row.notification_id === "string" ? row.notification_id.trim() : "";
    if (!notificationId || seen.has(notificationId)) continue;
    seen.add(notificationId);
    items.push({
      notificationId,
      type: String(row.notification_type ?? ""),
      createdAt: String(row.created_at ?? ""),
    });
    if (items.length >= limit) break;
  }
  return items;
}

/** Un recordatorio ya intentado no se reenvía, aunque el cron vuelva a correr. */
export async function hasPushNotificationDelivery(userId: string, notificationId: string): Promise<boolean> {
  const service = createServiceClient();
  const { data, error } = await service
    .from("player_push_deliveries")
    .select("id")
    .eq("player_account_id", userId)
    .eq("notification_id", notificationId)
    .limit(1);
  if (error) throw error;
  return Boolean(data?.length);
}
