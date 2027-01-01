"use client";

import { readPushCapabilities, type PushCapabilitySnapshot } from "./capabilities";

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) output[i] = raw.charCodeAt(i);
  return output;
}

export async function getReadyPushRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (!("serviceWorker" in navigator)) return null;
  try {
    return await navigator.serviceWorker.ready;
  } catch {
    return null;
  }
}

export async function getLocalPushSubscription(): Promise<PushSubscription | null> {
  const registration = await getReadyPushRegistration();
  if (!registration?.pushManager) return null;
  try {
    return await registration.pushManager.getSubscription();
  } catch {
    return null;
  }
}

async function fetchPublicKey(): Promise<string> {
  const response = await fetch("/api/player/push/public-key", { cache: "no-store" });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || typeof body.publicKey !== "string") {
    throw new Error(body.error || "Las notificaciones todavía no están disponibles.");
  }
  return body.publicKey;
}

export async function prefetchPushResources(): Promise<{ publicKey: string; registration: ServiceWorkerRegistration } | null> {
  const capabilities = readPushCapabilities();
  if (!capabilities.compatible) return null;
  const [publicKey, registration] = await Promise.all([fetchPublicKey(), getReadyPushRegistration()]);
  if (!registration) return null;
  return { publicKey, registration };
}

function deviceLabel(capabilities: PushCapabilitySnapshot): string {
  if (capabilities.platform === "ios") return capabilities.standalone ? "iPhone (app)" : "iPhone";
  if (capabilities.platform === "android") return capabilities.standalone ? "Android (app)" : "Android";
  return "Computadora";
}

export async function subscribeCurrentDevice(prefetched?: {
  publicKey: string;
  registration: ServiceWorkerRegistration;
} | null): Promise<PushSubscription> {
  const resources = prefetched ?? (await prefetchPushResources());
  if (!resources) throw new Error("Este dispositivo no puede recibir notificaciones.");
  const existing = await resources.registration.pushManager.getSubscription();
  if (existing) return existing;
  return resources.registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(resources.publicKey) as BufferSource,
  });
}

export async function registerLocalSubscription(subscription: PushSubscription): Promise<void> {
  const json = subscription.toJSON();
  const capabilities = readPushCapabilities();
  const response = await fetch("/api/player/push/subscriptions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      endpoint: json.endpoint,
      keys: json.keys,
      platform: capabilities.platform,
      deviceLabel: deviceLabel(capabilities),
    }),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || "No pudimos guardar la suscripción.");
}

export async function backendHasSubscription(endpoint: string): Promise<boolean> {
  const response = await fetch("/api/player/push/status", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ endpoint }),
  });
  if (!response.ok) return false;
  const body = await response.json().catch(() => ({}));
  return Boolean(body.registered);
}

export async function reconcilePushSubscription(): Promise<"active" | "missing" | "skipped"> {
  const capabilities = readPushCapabilities();
  if (!capabilities.compatible || capabilities.permission !== "granted") return "skipped";
  const local = await getLocalPushSubscription();
  if (!local) return "missing";
  const registered = await backendHasSubscription(local.endpoint);
  if (registered) return "active";
  await registerLocalSubscription(local);
  return "active";
}

export async function disableCurrentDevicePush(): Promise<void> {
  const local = await getLocalPushSubscription();
  if (local) {
    await fetch("/api/player/push/unsubscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ endpoint: local.endpoint }),
    }).catch(() => undefined);
    await local.unsubscribe().catch(() => undefined);
  }
}

export async function detachPushOnLogout(): Promise<void> {
  await disableCurrentDevicePush();
}

/**
 * Debe llamarse desde un gesto del usuario. El permiso nativo se pide de
 * inmediato, antes de cualquier otra espera, para no perder el gesto en iOS.
 */
export async function activatePushFromUserGesture(prefetched?: {
  publicKey: string;
  registration: ServiceWorkerRegistration;
} | null): Promise<void> {
  if (typeof Notification === "undefined") {
    throw new Error("Este dispositivo no puede recibir notificaciones.");
  }
  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    const error = new Error("permission-denied");
    error.name = "PushPermissionDenied";
    throw error;
  }
  const subscription = await subscribeCurrentDevice(prefetched);
  await registerLocalSubscription(subscription);
}
