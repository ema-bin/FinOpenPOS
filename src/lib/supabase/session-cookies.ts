import type { CookieOptions } from "@supabase/ssr";

/** Misma vida útil que usa Supabase Auth para la sesión persistente. */
export const SESSION_COOKIE_MAX_AGE = 60 * 60 * 24 * 400;

/**
 * Las cookies de sesión solo las lee el servidor.
 * El navegador ya no usa el cliente de Supabase: pide /api/admin/session.
 */
export function withSessionCookieOptions(
  secure: boolean,
  options?: CookieOptions
): CookieOptions {
  return {
    ...options,
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: options?.path ?? "/",
  };
}

export function isAuthCookieName(name: string): boolean {
  return name.includes("-auth-token");
}
