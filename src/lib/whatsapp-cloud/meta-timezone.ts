/** IANA a partir del timezone_id numérico de la cuenta de mensajería de Meta. */
const META_TIMEZONES: Record<string, string> = {
  "9": "America/Argentina/San_Luis",
  "10": "America/Argentina/Buenos_Aires",
  "11": "America/Argentina/Salta",
  "25": "America/Sao_Paulo",
  "41": "America/Santiago",
  "43": "America/Bogota",
  "94": "America/Mexico_City",
  "103": "America/Lima",
  "111": "America/Asuncion",
  "138": "America/Montevideo",
  "196": "America/Argentina/Catamarca",
  "197": "America/Argentina/Cordoba",
  "198": "America/Argentina/Jujuy",
  "199": "America/Argentina/La_Rioja",
  "200": "America/Argentina/Mendoza",
  "201": "America/Argentina/Rio_Gallegos",
  "202": "America/Argentina/San_Juan",
  "203": "America/Argentina/Tucuman",
  "204": "America/Argentina/Ushuaia",
  "474": "UTC",
  "479": "America/Buenos_Aires",
};

export const FALLBACK_MESSAGING_TIMEZONE = "America/Argentina/Buenos_Aires";

export function isValidTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

export function resolveMessagingTimeZone(timezoneId: string | number | null | undefined): {
  timeZone: string;
  fallback: boolean;
} {
  const raw = String(timezoneId ?? "").trim();
  if (raw.includes("/") && isValidTimeZone(raw)) {
    return { timeZone: raw, fallback: false };
  }
  const mapped = META_TIMEZONES[raw];
  if (mapped && isValidTimeZone(mapped)) {
    return { timeZone: mapped === "America/Buenos_Aires" ? "America/Argentina/Buenos_Aires" : mapped, fallback: false };
  }
  return { timeZone: FALLBACK_MESSAGING_TIMEZONE, fallback: true };
}
