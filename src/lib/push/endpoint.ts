/**
 * Validación del endpoint de suscripción Web Push.
 * Solo se aceptan HTTPS de servicios push conocidos: evita SSRF hacia IPs,
 * localhost o hosts arbitrarios cuando el backend envía la notificación.
 */

const MAX_ENDPOINT_LENGTH = 2048;

const ALLOWED_HOST_PATTERNS: RegExp[] = [
  /^(?:[a-z0-9-]+\.)*fcm\.googleapis\.com$/i,
  /^(?:[a-z0-9-]+\.)*push\.services\.mozilla\.com$/i,
  /^(?:[a-z0-9-]+\.)*notify\.windows\.com$/i,
  /^(?:[a-z0-9-]+\.)*push\.apple\.com$/i,
  /^web\.push\.apple\.com$/i,
];

const BLOCKED_HOSTS = new Set(["localhost", "127.0.0.1", "0.0.0.0", "::1"]);

function isIpLiteral(hostname: string): boolean {
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname)) return true;
  return hostname.includes(":");
}

export function isAllowedPushEndpoint(endpoint: unknown): endpoint is string {
  if (typeof endpoint !== "string") return false;
  const value = endpoint.trim();
  if (!value || value.length > MAX_ENDPOINT_LENGTH) return false;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== "https:") return false;
  if (url.username || url.password) return false;
  if (url.port && url.port !== "443") return false;
  const host = url.hostname.toLowerCase();
  if (!host || BLOCKED_HOSTS.has(host) || isIpLiteral(host)) return false;
  if (host.endsWith(".local") || host.endsWith(".internal")) return false;
  return ALLOWED_HOST_PATTERNS.some((pattern) => pattern.test(host));
}

const BASE64URL = /^[A-Za-z0-9_-]+={0,2}$/;

export function isPushKey(value: unknown, min: number, max: number): value is string {
  if (typeof value !== "string") return false;
  const key = value.trim();
  if (key.length < min || key.length > max) return false;
  return BASE64URL.test(key);
}

export function endpointHint(endpoint: string): string {
  if (endpoint.length <= 12) return "suscripcion";
  return `…${endpoint.slice(-8)}`;
}
