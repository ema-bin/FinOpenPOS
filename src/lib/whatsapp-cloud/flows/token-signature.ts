import { createHmac, timingSafeEqual } from "node:crypto";

function decodePart(part: string): Buffer | null {
  try {
    return Buffer.from(part, "base64url");
  } catch {
    return null;
  }
}

/**
 * Data API 4.0: JWT HS256 firmado con el App Secret.
 * Si Meta no envía la firma, no se rechaza solo por ausencia.
 */
export function verifyFlowTokenSignature(
  signature: string | null | undefined,
  flowToken: string,
  appSecret: string
): boolean {
  if (!signature) return true;
  if (!appSecret || !flowToken) return false;
  const parts = signature.split(".");
  if (parts.length !== 3) return false;
  const [headerPart, payloadPart, signaturePart] = parts;
  const headerJson = decodePart(headerPart)?.toString("utf8");
  const payloadJson = decodePart(payloadPart)?.toString("utf8");
  const provided = decodePart(signaturePart);
  if (!headerJson || !payloadJson || !provided) return false;

  let header: { alg?: string };
  let payload: { flow_token?: string };
  try {
    header = JSON.parse(headerJson) as { alg?: string };
    payload = JSON.parse(payloadJson) as { flow_token?: string };
  } catch {
    return false;
  }
  if (header.alg !== "HS256") return false;
  if (payload.flow_token !== flowToken) return false;

  const expected = createHmac("sha256", appSecret).update(`${headerPart}.${payloadPart}`).digest();
  if (expected.length !== provided.length) return false;
  return timingSafeEqual(expected, provided);
}

export function signFlowTokenForTest(flowToken: string, appSecret: string): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(JSON.stringify({ flow_token: flowToken })).toString("base64url");
  const signature = createHmac("sha256", appSecret).update(`${header}.${payload}`).digest("base64url");
  return `${header}.${payload}.${signature}`;
}
