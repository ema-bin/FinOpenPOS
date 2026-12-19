import { phoneMatchKey } from "@/lib/whatsapp-cloud/phone";

export const WHATSAPP_FLOW_POC_NAME = "pcp_availability_poc";
export const WHATSAPP_FLOW_JSON_VERSION = "7.3";
export const WHATSAPP_FLOW_DATA_API_VERSION = "4.0";
export const WHATSAPP_FLOW_MESSAGE_VERSION = "3";

function flagOn(value: string | undefined): boolean {
  const normalized = (value ?? "").trim().toLowerCase();
  return normalized === "true" || normalized === "1" || normalized === "on";
}

/** Default false: el bot actual no cambia hasta habilitar la prueba. */
export function whatsappFlowsPocEnabled(): boolean {
  return flagOn(process.env.WHATSAPP_FLOWS_POC_ENABLED);
}

export function whatsappFlowsPocAllowedPhones(): string[] {
  return (process.env.WHATSAPP_FLOWS_POC_ALLOWED_PHONES ?? "")
    .split(/[,;\n]+/)
    .map((value) => value.trim())
    .filter(Boolean);
}

export function whatsappFlowsPocClubId(): number | null {
  const value = Number((process.env.WHATSAPP_FLOWS_POC_CLUB_ID ?? "").trim());
  return Number.isInteger(value) && value > 0 ? value : null;
}

export function whatsappFlowsPocFlowId(): string {
  return (process.env.WHATSAPP_FLOWS_POC_FLOW_ID ?? "").trim();
}

export function whatsappFlowsPocMode(): "draft" | "published" {
  return (process.env.WHATSAPP_FLOWS_POC_MODE ?? "draft").trim().toLowerCase() === "published"
    ? "published"
    : "draft";
}

export function whatsappFlowsSessionTtlMinutes(): number {
  const value = Number((process.env.WHATSAPP_FLOWS_SESSION_TTL_MINUTES ?? "").trim());
  return Number.isFinite(value) && value >= 1 && value <= 24 * 60 ? Math.round(value) : 30;
}

/** Horizonte del CalendarPicker. No es un tope de negocio de 7 días. */
export function whatsappFlowsPocMaxDays(): number {
  const value = Number((process.env.WHATSAPP_FLOWS_POC_MAX_DAYS ?? "").trim());
  return Number.isFinite(value) && value >= 1 && value <= 366 ? Math.round(value) : 90;
}

export function whatsappFlowsPrivateKey(): string {
  return (process.env.WHATSAPP_FLOWS_PRIVATE_KEY ?? "").replace(/\\n/g, "\n").trim();
}

export function whatsappFlowsPrivateKeyPassphrase(): string {
  return process.env.WHATSAPP_FLOWS_PRIVATE_KEY_PASSPHRASE ?? "";
}

export function isFlowsPocPhoneAllowed(waId: string): boolean {
  const allowed = whatsappFlowsPocAllowedPhones();
  if (allowed.length === 0) return false;
  const key = phoneMatchKey(waId);
  return allowed.some((entry) => entry === waId || (key != null && phoneMatchKey(entry) === key));
}
