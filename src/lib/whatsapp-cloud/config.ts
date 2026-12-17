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

export function graphMessagesUrl(phoneNumberId: string): string {
  const version = whatsappGraphApiVersion().replace(/^\/+|\/+$/g, "");
  const id = encodeURIComponent(phoneNumberId);
  return `https://graph.facebook.com/${version}/${id}/messages`;
}
