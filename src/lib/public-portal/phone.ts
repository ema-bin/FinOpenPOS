export function formatPublicPhone(raw: string | null | undefined): string | null {
  const digits = String(raw ?? "").replace(/\D/g, "");
  if (!digits) return null;
  const local = digits.startsWith("54") ? digits.slice(digits.startsWith("549") ? 3 : 2) : digits;
  if (local.length === 10) return `(${local.slice(0, 4)}) ${local.slice(4)}`;
  if (local.length === 8) return `${local.slice(0, 4)} ${local.slice(4)}`;
  return raw?.trim() || digits;
}

export function mapsSearchUrl(input: {
  mapsUrl?: string | null;
  address?: string | null;
  city?: string | null;
  province?: string | null;
}): string | null {
  if (input.mapsUrl) return input.mapsUrl;
  const query = [input.address, input.city, input.province].map((item) => (item ?? "").trim()).filter(Boolean);
  if (query.length < 2) return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query.join(", "))}`;
}
