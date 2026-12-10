import { describe, expect, it } from "vitest";
import { signWhatsAppBody, verifyWhatsAppSignature } from "@/lib/whatsapp-cloud/signature";

describe("verifyWhatsAppSignature", () => {
  const secret = "test-app-secret";
  const body = '{"object":"whatsapp_business_account"}';

  it("acepta firma válida", () => {
    const header = signWhatsAppBody(body, secret);
    expect(verifyWhatsAppSignature(body, header, secret)).toBe(true);
  });

  it("rechaza firma inválida", () => {
    expect(verifyWhatsAppSignature(body, "sha256=deadbeef", secret)).toBe(false);
  });

  it("rechaza firma ausente o secret vacío", () => {
    expect(verifyWhatsAppSignature(body, null, secret)).toBe(false);
    expect(verifyWhatsAppSignature(body, signWhatsAppBody(body, secret), "")).toBe(false);
  });

  it("rechaza body alterado", () => {
    const header = signWhatsAppBody(body, secret);
    expect(verifyWhatsAppSignature(body + " ", header, secret)).toBe(false);
  });
});
