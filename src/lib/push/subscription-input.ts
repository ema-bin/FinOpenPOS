import { isAllowedPushEndpoint, isPushKey } from "./endpoint";

export type PushPlatform = "ios" | "android" | "desktop" | "unknown";

export type ParsedPushSubscription = {
  endpoint: string;
  p256dh: string;
  auth: string;
  platform: PushPlatform;
  deviceLabel: string | null;
};

const PLATFORMS = new Set<PushPlatform>(["ios", "android", "desktop", "unknown"]);

export function parsePushSubscriptionBody(body: unknown): ParsedPushSubscription | null {
  if (!body || typeof body !== "object") return null;
  const raw = body as Record<string, unknown>;
  const keys = raw.keys && typeof raw.keys === "object" ? (raw.keys as Record<string, unknown>) : raw;
  const endpoint = typeof raw.endpoint === "string" ? raw.endpoint.trim() : "";
  const p256dh = typeof keys.p256dh === "string" ? keys.p256dh.trim() : "";
  const auth = typeof keys.auth === "string" ? keys.auth.trim() : "";
  if (!isAllowedPushEndpoint(endpoint)) return null;
  if (!isPushKey(p256dh, 80, 120)) return null;
  if (!isPushKey(auth, 16, 48)) return null;
  const platformRaw = typeof raw.platform === "string" ? raw.platform : "unknown";
  const platform = PLATFORMS.has(platformRaw as PushPlatform) ? (platformRaw as PushPlatform) : "unknown";
  const label = typeof raw.deviceLabel === "string" ? raw.deviceLabel.trim().slice(0, 80) : "";
  return {
    endpoint,
    p256dh,
    auth,
    platform,
    deviceLabel: label || null,
  };
}

export function parseEndpointOnly(body: unknown): string | null {
  if (!body || typeof body !== "object") return null;
  const endpoint = (body as Record<string, unknown>).endpoint;
  return isAllowedPushEndpoint(endpoint) ? endpoint.trim() : null;
}
