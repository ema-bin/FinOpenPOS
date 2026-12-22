function trimUrl(value: unknown): string {
  return String(value ?? "").trim();
}

function withHttps(value: string): string {
  if (/^https?:\/\//i.test(value)) return value;
  return `https://${value.replace(/^\/+/, "")}`;
}

/** Acepta enlace, dominio o usuario de Instagram y lo deja listo para abrir. */
export function normalizeInstagramUrl(value: unknown): string | null {
  const text = trimUrl(value);
  if (!text) return null;
  const handle = text.replace(/^@/, "");
  if (/^[A-Za-z0-9._]{1,30}$/.test(handle) && !handle.includes(".")) {
    return `https://instagram.com/${handle}`;
  }
  const candidate = withHttps(text.replace(/^@/, ""));
  try {
    const url = new URL(candidate);
    if (!/instagram\.com$/i.test(url.hostname) && !/\.instagram\.com$/i.test(url.hostname)) {
      if (/^[A-Za-z0-9._]{1,30}$/.test(handle)) return `https://instagram.com/${handle}`;
      return null;
    }
    return url.toString().slice(0, 500);
  } catch {
    return null;
  }
}

/** Acepta un sitio con o sin https. */
export function normalizeWebsiteUrl(value: unknown): string | null {
  const text = trimUrl(value);
  if (!text) return null;
  if (text.startsWith("/")) return text.slice(0, 300);
  try {
    const url = new URL(withHttps(text));
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.toString().slice(0, 500);
  } catch {
    return null;
  }
}

export function normalizeMapsUrl(value: unknown): string | null {
  return normalizeWebsiteUrl(value);
}

export function normalizeFacebookUrl(value: unknown): string | null {
  const text = trimUrl(value);
  if (!text) return null;
  const handle = text.replace(/^@/, "");
  if (/^[A-Za-z0-9.]{1,50}$/.test(handle) && !handle.includes(".")) {
    return `https://facebook.com/${handle}`;
  }
  const candidate = withHttps(text.replace(/^@/, ""));
  try {
    const url = new URL(candidate);
    if (!/facebook\.com$/i.test(url.hostname) && !/\.facebook\.com$/i.test(url.hostname) && !/fb\.com$/i.test(url.hostname)) {
      return normalizeWebsiteUrl(text);
    }
    return url.toString().slice(0, 500);
  } catch {
    return null;
  }
}
