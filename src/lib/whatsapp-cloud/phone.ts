import { parsePhoneNumberFromString, type PhoneNumber } from "libphonenumber-js";

const DEFAULT_COUNTRY = "AR" as const;
const AR_NATIONAL_KEY_LENGTH = 10;

function parse(raw: string): PhoneNumber | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const digits = trimmed.replace(/\D/g, "");
  if (!digits) return undefined;
  if (trimmed.startsWith("+")) return parsePhoneNumberFromString(`+${digits}`);
  if (digits.startsWith("00")) return parsePhoneNumberFromString(`+${digits.slice(2)}`);
  // Código de área argentino nunca empieza con 5: "54…" largo es internacional.
  if (digits.startsWith("54") && digits.length >= 12) {
    return parsePhoneNumberFromString(`+${digits}`);
  }
  return parsePhoneNumberFromString(digits, DEFAULT_COUNTRY);
}

/**
 * Clave comparable de un teléfono.
 * Argentina: los 10 dígitos nacionales (área + abonado), sin 0, sin 15 y sin el 9 de móvil,
 * así "02923 15-123456", "2923123456" y "+54 9 2923 12-3456" dan la misma clave.
 * Otros países: E.164 sin "+". null si no se puede determinar con certeza.
 */
export function phoneMatchKey(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const parsed = parse(raw);
  if (!parsed) return null;
  if (parsed.countryCallingCode === "54") {
    let national = String(parsed.nationalNumber);
    if (national.length === AR_NATIONAL_KEY_LENGTH + 1 && national.startsWith("9")) {
      national = national.slice(1);
    }
    return national.length === AR_NATIONAL_KEY_LENGTH ? `54${national}` : null;
  }
  return parsed.isPossible() ? parsed.number.replace(/^\+/, "") : null;
}

/** E.164 ("+549…") del identificador de WhatsApp, si es un número válido. */
export function waIdToE164(waId: string): string | null {
  const parsed = parse(`+${waId.replace(/\D/g, "")}`);
  return parsed?.isPossible() ? parsed.number : null;
}

/** Sufijo indexado en la base para prefiltrar candidatos (nunca alcanza para asociar). */
export function phoneSuffixForLookup(key: string | null): string | null {
  if (!key || key.length < 6) return null;
  return key.slice(-6);
}

export function phonesMatch(a: string | null | undefined, b: string | null | undefined): boolean {
  const left = phoneMatchKey(a);
  const right = phoneMatchKey(b);
  return left != null && left === right;
}
