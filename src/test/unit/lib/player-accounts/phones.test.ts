import { describe, expect, it } from "vitest";
import { maskPhone, normalizePhone, phonesMatch } from "@/lib/player-accounts/phones";

describe("normalizePhone", () => {
  it("normaliza formatos argentinos habituales a E.164", () => {
    expect(normalizePhone("+54 9 2923 123456").e164).toBe("+5492923123456");
    expect(normalizePhone("5492923123456").e164).toBe("+5492923123456");
    expect(normalizePhone("02923 15 123456").e164).toBe("+5492923123456");
    expect(normalizePhone("2923123456").status).toBe("valid");
  });

  it("no modifica el valor original y marca faltantes", () => {
    expect(normalizePhone("").status).toBe("missing");
    expect(normalizePhone("2923123456").original).toBe("2923123456");
  });

  it("marca números incompletos como inválidos", () => {
    expect(normalizePhone("123").status).toBe("invalid");
  });

  it("compara teléfonos equivalentes y oculta el número", () => {
    expect(phonesMatch("2923-123456", "+54 9 2923 123456")).toBe(true);
    expect(maskPhone("+5492923123456")).toMatch(/X/);
  });
});
