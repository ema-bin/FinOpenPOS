import { safePlayerReturnPath } from "@/lib/player-accounts/redirects";

const RESERVED_FIRST_SEGMENTS = new Set([
  "admin",
  "api",
  "auth",
  "login",
  "home",
  "producto",
  "privacidad",
  "sin-acceso",
  "tv",
  "error",
  "dashboard",
]);

export function safePushPath(value: string | null | undefined, fallback = "/perfil"): string {
  const candidate = safePlayerReturnPath(value, fallback);
  const first = candidate.split("?")[0]?.split("/").filter(Boolean)[0] ?? "";
  if (RESERVED_FIRST_SEGMENTS.has(first)) return fallback;
  return candidate;
}

export const MAX_PUSH_PAYLOAD_BYTES = 3500;

export type PushNotificationType =
  | "test"
  | "booking"
  | "tournament"
  | "club"
  | "account"
  | "security";

export type PushPayload = {
  id: string;
  type: string;
  title: string;
  body: string;
  url: string;
  tag: string;
};

const TYPES = new Set(["test", "booking", "tournament", "club", "account", "security"]);

export function sanitizePushText(value: unknown, fallback: string, max: number): string {
  const text = typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
  if (!text) return fallback;
  return text.slice(0, max);
}

export function buildPushPayload(input: {
  id?: string;
  type?: string;
  title?: string;
  body?: string;
  url?: string;
  tag?: string;
}): PushPayload {
  const type = TYPES.has(String(input.type ?? "")) ? String(input.type) : "account";
  const url = safePushPath(input.url, "/perfil");
  return {
    id: sanitizePushText(input.id, cryptoRandomId(), 80),
    type,
    title: sanitizePushText(input.title, "PadelCentral", 80),
    body: sanitizePushText(input.body, "Tenés una novedad en PadelCentral.", 180),
    url,
    tag: sanitizePushText(input.tag, `pc-${type}`, 64),
  };
}

export function serializePushPayload(payload: PushPayload): string {
  const json = JSON.stringify(payload);
  if (Buffer.byteLength(json, "utf8") > MAX_PUSH_PAYLOAD_BYTES) {
    throw new Error("El payload de la notificación es demasiado grande.");
  }
  return json;
}

export const TEST_PUSH_PAYLOAD: Omit<PushPayload, "id"> = {
  type: "test",
  title: "PadelCentral",
  body: "¡Listo! Las notificaciones están funcionando correctamente.",
  url: "/perfil",
  tag: "pc-test",
};

function cryptoRandomId(): string {
  return `n-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
