import { afterEach, describe, expect, it } from "vitest";
import { resolvePlayerAccountFlags, playerAccountsTestAuthEnabled, playerAccountsMockMessaging } from "@/lib/player-accounts/flags";
import { generateOpaqueToken, hashToken, hashOtp, safeEqualHex } from "@/lib/player-accounts/tokens";
import { safePlayerReturnPath } from "@/lib/player-accounts/redirects";
import { namesCompatible } from "@/lib/player-accounts/names";

const ORIGINAL = { ...process.env };

afterEach(() => {
  process.env = { ...ORIGINAL };
});

describe("flags", () => {
  it("queda apagado si el flag global no está activo", () => {
    process.env.PLAYER_ACCOUNTS_ENABLED = "false";
    expect(resolvePlayerAccountFlags("pcp", { accounts_enabled: true }).accounts).toBe(false);
  });

  it("permite activar solo PCP", () => {
    process.env.PLAYER_ACCOUNTS_ENABLED = "true";
    process.env.PLAYER_ACCOUNTS_LINK_REQUESTS = "true";
    process.env.PLAYER_ACCOUNTS_CLUB_SLUGS = "pcp";
    expect(resolvePlayerAccountFlags("pcp", { accounts_enabled: true, link_requests_enabled: true }).linkRequests).toBe(true);
    expect(resolvePlayerAccountFlags("otro", { accounts_enabled: true, link_requests_enabled: true }).accounts).toBe(false);
  });

  it("nunca habilita auth de prueba ni mock en producción", () => {
    process.env.NODE_ENV = "production";
    process.env.PLAYER_ACCOUNTS_TEST_AUTH = "1";
    process.env.PLAYER_ACCOUNTS_MOCK_MESSAGING = "1";
    expect(playerAccountsTestAuthEnabled()).toBe(false);
    expect(playerAccountsMockMessaging()).toBe(false);
  });
});

describe("tokens y redirects", () => {
  it("genera tokens opacos y hashes estables", () => {
    const token = generateOpaqueToken();
    expect(token.length).toBeGreaterThan(20);
    expect(hashToken(token)).toHaveLength(64);
    expect(safeEqualHex(hashOtp("abc", "123456"), hashOtp("abc", "123456"))).toBe(true);
  });

  it("bloquea redirects externos", () => {
    expect(safePlayerReturnPath("https://evil.test")).toBe("/jugar");
    expect(safePlayerReturnPath("//evil.test")).toBe("/jugar");
    expect(safePlayerReturnPath("/pcp")).toBe("/pcp");
    expect(safePlayerReturnPath("/perfil")).toBe("/perfil");
  });

  it("compara nombres sin acentos ni mayúsculas", () => {
    expect(namesCompatible("emanuel", "miranda", "Emanuel", "Miranda")).toBe(true);
    expect(namesCompatible("Juan", "Perez", "Emanuel", "Miranda")).toBe(false);
  });
});
