/** Configuración global de WhatsApp Cloud API (solo servidor). */

export const WHATSAPP_TEST_TOKEN_REF = "env:WHATSAPP_TEST_ACCESS_TOKEN";
export const WHATSAPP_TOKEN_REF = "env:WHATSAPP_ACCESS_TOKEN";

export function whatsappAppSecret(): string {
  return (process.env.WHATSAPP_APP_SECRET ?? "").trim();
}

export function whatsappWebhookVerifyToken(): string {
  return (process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN ?? "").trim();
}

export function whatsappGraphApiVersion(): string {
  const version = (process.env.WHATSAPP_GRAPH_API_VERSION ?? "v21.0").trim();
  return version || "v21.0";
}

export function whatsappTestAccessToken(): string {
  return (process.env.WHATSAPP_TEST_ACCESS_TOKEN ?? "").trim();
}

export function whatsappAccessToken(): string {
  return (process.env.WHATSAPP_ACCESS_TOKEN ?? "").trim();
}

/** Phone Number ID del número central de PadelCentral (atiende a todos los complejos). */
export function whatsappCentralPhoneNumberId(): string {
  return (process.env.WHATSAPP_CENTRAL_PHONE_NUMBER_ID ?? "").trim();
}

/** Número central en formato internacional, solo dígitos (para links wa.me y QR). */
export function whatsappCentralPhoneNumber(): string {
  return (process.env.WHATSAPP_CENTRAL_PHONE_NUMBER ?? "").replace(/\D/g, "");
}

export type ConversationsMode = "off" | "allowlist" | "on";

/**
 * Activación progresiva del bot conversacional del número central.
 * off: comportamiento anterior. allowlist: solo los wa_id de WHATSAPP_CONVERSATIONS_ALLOWLIST.
 * on: todos.
 */
export function whatsappConversationsMode(): ConversationsMode {
  const value = (process.env.WHATSAPP_CONVERSATIONS_MODE ?? "").trim().toLowerCase();
  return value === "on" || value === "allowlist" ? value : "off";
}

export function whatsappConversationsAllowlist(): string[] {
  return (process.env.WHATSAPP_CONVERSATIONS_ALLOWLIST ?? "")
    .split(/[,;\n]+/)
    .map((value) => value.replace(/\D/g, ""))
    .filter(Boolean);
}

/** Minutos de inactividad hasta que expira el contexto temporal (default 30). */
export function whatsappContextTtlMinutes(): number {
  const value = Number((process.env.WHATSAPP_CONTEXT_TTL_MINUTES ?? "").trim());
  return Number.isFinite(value) && value >= 1 && value <= 24 * 60 ? Math.round(value) : 30;
}

export function graphMessagesUrl(phoneNumberId: string): string {
  const version = whatsappGraphApiVersion().replace(/^\/+|\/+$/g, "");
  const id = encodeURIComponent(phoneNumberId);
  return `https://graph.facebook.com/${version}/${id}/messages`;
}
