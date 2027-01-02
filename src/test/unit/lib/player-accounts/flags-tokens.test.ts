import { afterEach, describe, expect, it } from "vitest";
import { resolvePlayerAccountFlags, playerAccountsTestAuthEnabled, playerAccountsMockMessaging, onlineBookingEnabled, onlineCancellationEnabled, parseClubPlayerAccountSettingsInput } from "@/lib/player-accounts/flags";
import { bookingPublicMessage } from "@/lib/player-accounts/booking-messages";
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

  it("deja las reservas online apagadas hasta activarlas", () => {
    process.env.PLAYER_ACCOUNTS_ENABLED = "true";
    process.env.PLAYER_ACCOUNTS_CLUB_SLUGS = "pcp";
    process.env.PLAYER_ONLINE_BOOKING_ENABLED = "false";
    expect(onlineBookingEnabled("pcp", { accounts_enabled: true, online_booking_enabled: true })).toBe(false);
    process.env.PLAYER_ONLINE_BOOKING_ENABLED = "true";
    expect(onlineBookingEnabled("pcp", { accounts_enabled: true, online_booking_enabled: false })).toBe(false);
    expect(onlineBookingEnabled("pcp", { accounts_enabled: true, online_booking_enabled: true })).toBe(true);
  });

  it("deja las cancelaciones online apagadas hasta activarlas", () => {
    process.env.PLAYER_ACCOUNTS_ENABLED = "true";
    process.env.PLAYER_ACCOUNTS_CLUB_SLUGS = "pcp";
    process.env.PLAYER_ONLINE_CANCELLATION_ENABLED = "false";
    expect(onlineCancellationEnabled("pcp", { accounts_enabled: true, online_cancellation_enabled: true })).toBe(false);
    process.env.PLAYER_ONLINE_CANCELLATION_ENABLED = "true";
    expect(onlineCancellationEnabled("pcp", { accounts_enabled: true, online_cancellation_enabled: false })).toBe(false);
    expect(onlineCancellationEnabled("pcp", { accounts_enabled: true, online_cancellation_enabled: true })).toBe(true);
  });

  it("parsea los interruptores de la configuración del club y apaga todo si se apagan las cuentas", () => {
    expect(
      parseClubPlayerAccountSettingsInput({
        accounts_enabled: true,
        link_requests_enabled: true,
        online_booking_enabled: true,
      }),
    ).toEqual({
      ok: true,
      value: {
        accountsEnabled: true,
        linkRequestsEnabled: true,
        invitationsEnabled: false,
        qrEnabled: false,
        onlineBookingEnabled: true,
        onlineCancellationEnabled: false,
      },
    });
    expect(
      parseClubPlayerAccountSettingsInput({ accounts_enabled: false, online_booking_enabled: true }),
    ).toEqual({
      ok: true,
      value: {
        accountsEnabled: false,
        linkRequestsEnabled: false,
        invitationsEnabled: false,
        qrEnabled: false,
        onlineBookingEnabled: false,
        onlineCancellationEnabled: false,
      },
    });
    expect(parseClubPlayerAccountSettingsInput({ accounts_enabled: "sí" })).toEqual({
      ok: false,
      error: "Hay un interruptor inválido",
    });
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
    expect(safePlayerReturnPath("/mis-turnos")).toBe("/mis-turnos");
    expect(safePlayerReturnPath("/notificaciones")).toBe("/notificaciones");
  });

  it("traduce los códigos de reserva online", () => {
    expect(bookingPublicMessage("TAKEN")).toMatch(/disponible/);
    expect(bookingPublicMessage("RESERVATION:LIMIT")).toMatch(/máximo/);
    expect(bookingPublicMessage("LATE")).toMatch(/cancelar/);
  });

  it("compara nombres sin acentos ni mayúsculas", () => {
    expect(namesCompatible("emanuel", "miranda", "Emanuel", "Miranda")).toBe(true);
    expect(namesCompatible("Juan", "Perez", "Emanuel", "Miranda")).toBe(false);
  });
});
