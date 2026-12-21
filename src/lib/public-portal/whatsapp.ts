import { phoneMatchKey } from "@/lib/whatsapp-cloud/phone";

export function publicWhatsAppDigits(raw: string | null | undefined): string | null {
  const key = phoneMatchKey(raw);
  if (!key) return null;
  if (key.startsWith("54") && key.length === 12) return `549${key.slice(2)}`;
  return key;
}

export function publicWhatsAppUrl(input: {
  phone: string | null | undefined;
  message: string;
}): string | null {
  const digits = publicWhatsAppDigits(input.phone);
  if (!digits) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(input.message)}`;
}

export function configuredPublicWhatsapp(
  ...candidates: Array<string | null | undefined>
): string | null {
  for (const candidate of candidates) {
    const value = (candidate ?? "").trim();
    if (value && publicWhatsAppDigits(value)) return value;
  }
  return null;
}

export function reservationRequestMessage(input: {
  courtName: string;
  dateLabel: string;
  startTime: string;
  endTime: string;
  prefix?: string | null;
}): string {
  const intro = (input.prefix ?? "").trim() || "Hola, quisiera reservar";
  return `${intro} la ${input.courtName} para el ${input.dateLabel} de ${input.startTime} a ${input.endTime}.`;
}
