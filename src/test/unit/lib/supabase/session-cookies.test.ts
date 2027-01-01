import { describe, expect, it } from "vitest";
import { isAuthCookieName, withSessionCookieOptions } from "@/lib/supabase/session-cookies";

describe("cookies de sesión", () => {
  it("fuerza HttpOnly y SameSite Lax", () => {
    expect(withSessionCookieOptions(true, { path: "/", sameSite: "none", httpOnly: false })).toEqual({
      path: "/",
      sameSite: "lax",
      httpOnly: true,
      secure: true,
    });
  });

  it("reconoce las cookies de Supabase", () => {
    expect(isAuthCookieName("sb-demo-auth-token")).toBe(true);
    expect(isAuthCookieName("sb-demo-auth-token.0")).toBe(true);
    expect(isAuthCookieName("pc_player_return")).toBe(false);
  });
});
