import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveAccessToken } from "@/lib/whatsapp-cloud/accounts";
import { WHATSAPP_TEST_TOKEN_REF } from "@/lib/whatsapp-cloud/config";
import type { ClubWhatsAppAccount } from "@/lib/whatsapp-cloud/types";

function account(patch: Partial<ClubWhatsAppAccount>): ClubWhatsAppAccount {
  return {
    id: 1,
    club_id: 10,
    phone_number_id: "1521276641064474",
    waba_id: "1473701637577621",
    display_phone_number: "15556374804",
    access_token_ref: WHATSAPP_TEST_TOKEN_REF,
    status: "enabled",
    is_test_mode: true,
    ...patch,
  };
}

describe("resolveAccessToken", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("usa el token de prueba solo en modo test", () => {
    vi.stubEnv("WHATSAPP_TEST_ACCESS_TOKEN", "temporary-token");
    expect(resolveAccessToken(account({ is_test_mode: true }))).toBe("temporary-token");
    expect(() => resolveAccessToken(account({ is_test_mode: false }))).toThrow(/modo test/i);
  });

  it("rechaza referencias desconocidas (no usa credenciales ajenas)", () => {
    expect(() =>
      resolveAccessToken(account({ access_token_ref: "env:OTHER_CLUB_TOKEN", is_test_mode: true }))
    ).toThrow(/no soportada/i);
  });
});
