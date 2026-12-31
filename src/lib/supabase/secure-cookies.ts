/**
 * Las cookies de sesión llevan Secure cuando la request llegó por HTTPS.
 * Se mira el protocolo y no NODE_ENV para que un build local por HTTP siga andando.
 */
export function isSecureRequest(headers: Pick<Headers, "get">): boolean {
  return headers.get("x-forwarded-proto")?.split(",")[0]?.trim() === "https";
}
