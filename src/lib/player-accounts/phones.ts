import { parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js";

export type PhoneNormStatus = "valid" | "invalid" | "missing" | "ambiguous";

export type NormalizedPhone = {
  e164: string | null;
  status: PhoneNormStatus;
  original: string | null;
};

const DEFAULT_COUNTRY: CountryCode = "AR";

function digitsOnly(value: string): string {
  return value.replace(/\D/g, "");
}

function argentinaCandidates(raw: string): string[] {
  const digits = digitsOnly(raw);
  if (!digits) return [];
  const candidates = new Set<string>();
  candidates.add(raw);
  candidates.add(digits);

  if (digits.startsWith("54")) {
    candidates.add(`+${digits}`);
    if (digits.startsWith("549")) candidates.add(`+${digits}`);
    else candidates.add(`+549${digits.slice(2)}`);
  } else if (digits.startsWith("0")) {
    const withoutTrunk = digits.slice(1);
    candidates.add(withoutTrunk);
    const without15 = withoutTrunk.replace(/^(\d{2,4})15/, "$1");
    candidates.add(without15);
    candidates.add(`+54${without15}`);
    candidates.add(`+549${without15}`);
  } else {
    candidates.add(`+54${digits}`);
    candidates.add(`+549${digits}`);
    const without15 = digits.replace(/^(\d{2,4})15/, "$1");
    candidates.add(without15);
    candidates.add(`+549${without15}`);
  }
  return Array.from(candidates);
}

export function normalizePhone(raw: string | null | undefined, country: CountryCode = DEFAULT_COUNTRY): NormalizedPhone {
  const original = raw == null ? null : String(raw).trim();
  if (!original) return { e164: null, status: "missing", original };

  const parsedDirect = parsePhoneNumberFromString(original, country);
  if (parsedDirect?.isValid()) {
    return { e164: parsedDirect.number, status: "valid", original };
  }

  const unique = new Set<string>();
  for (const candidate of argentinaCandidates(original)) {
    const parsed = parsePhoneNumberFromString(candidate, country);
    if (parsed?.isValid()) unique.add(parsed.number);
  }

  if (unique.size === 1) {
    return { e164: Array.from(unique)[0], status: "valid", original };
  }
  if (unique.size > 1) {
    return { e164: null, status: "ambiguous", original };
  }

  const digits = digitsOnly(original);
  if (digits.length > 0 && digits.length < 8) {
    return { e164: null, status: "invalid", original };
  }
  return { e164: null, status: "invalid", original };
}

export function maskPhone(e164: string | null | undefined): string | null {
  if (!e164) return null;
  const digits = digitsOnly(e164);
  if (digits.length < 6) return "****";
  return `${digits.slice(0, 4)}${"X".repeat(Math.max(4, digits.length - 6))}${digits.slice(-2)}`;
}

/** Clave de comparación: en Argentina el 9 de celular no distingue a la persona. */
export function phoneMatchKey(raw: string | null | undefined): string | null {
  const normalized = normalizePhone(raw);
  if (!normalized.e164) return null;
  const digits = digitsOnly(normalized.e164);
  if (digits.startsWith("549") && digits.length >= 12) return `54${digits.slice(3)}`;
  return digits;
}

export function phonesMatch(a: string | null | undefined, b: string | null | undefined): boolean {
  const left = phoneMatchKey(a);
  const right = phoneMatchKey(b);
  return Boolean(left && right && left === right);
}
