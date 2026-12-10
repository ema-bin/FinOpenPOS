import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Valida X-Hub-Signature-256 de Meta (HMAC-SHA256 del raw body).
 * Formato del header: sha256=<hex>
 */
export function verifyWhatsAppSignature(
  rawBody: string | Buffer,
  signatureHeader: string | null | undefined,
  appSecret: string
): boolean {
  if (!appSecret || !signatureHeader) return false;
  const expected = signatureHeader.trim();
  if (!expected.toLowerCase().startsWith("sha256=")) return false;
  const providedHex = expected.slice("sha256=".length).trim();
  if (!/^[0-9a-fA-F]+$/.test(providedHex)) return false;

  const digest = createHmac("sha256", appSecret).update(rawBody).digest("hex");
  const a = Buffer.from(digest, "utf8");
  const b = Buffer.from(providedHex.toLowerCase(), "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/** Firma de prueba (tests). */
export function signWhatsAppBody(rawBody: string | Buffer, appSecret: string): string {
  const digest = createHmac("sha256", appSecret).update(rawBody).digest("hex");
  return `sha256=${digest}`;
}
