/**
 * Minúsculas, sin acentos ni signos, espacios simples.
 * Debe coincidir con public.wa_search_key() de scripts/add-whatsapp-conversations.sql.
 */
export function normalizeSearchText(value: string | null | undefined): string {
  return (value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const GREETING =
  /^(hola+|holis|buenas|buen dia|buenos dias|buenas tardes|buenas noches|hey|que tal|como va|saludos)( (que tal|como va|como estas|buenas|buen dia|todo bien))?$/;

export function isGreeting(normalized: string): boolean {
  return GREETING.test(normalized);
}

/** "1", "2"… (1-based). null si no es solo un número. */
export function parseOptionNumber(normalized: string): number | null {
  if (!/^\d{1,2}$/.test(normalized)) return null;
  const value = Number(normalized);
  return value >= 1 ? value : null;
}

export function truncate(value: string, max: number): string {
  if (value.length <= max) return value;
  return `${value.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
}
