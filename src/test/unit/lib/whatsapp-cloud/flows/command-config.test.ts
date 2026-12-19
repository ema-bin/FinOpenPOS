import { afterEach, describe, expect, it, vi } from "vitest";
import { isFlowsPocCommand } from "@/lib/whatsapp-cloud/flows/command";
import {
  isFlowsPocPhoneAllowed,
  whatsappFlowsPocEnabled,
} from "@/lib/whatsapp-cloud/flows/config";

describe("comando y aislamiento de Flows", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("acepta FLOW, flow y Probar flow", () => {
    expect(isFlowsPocCommand("FLOW")).toBe(true);
    expect(isFlowsPocCommand("flow")).toBe(true);
    expect(isFlowsPocCommand("  Probar   flow ")).toBe(true);
    expect(isFlowsPocCommand("hola")).toBe(false);
  });

  it("el flag arranca apagado y la allowlist vacía no abre la prueba", () => {
    vi.stubEnv("WHATSAPP_FLOWS_POC_ENABLED", "");
    vi.stubEnv("WHATSAPP_FLOWS_POC_ALLOWED_PHONES", "");
    expect(whatsappFlowsPocEnabled()).toBe(false);
    expect(isFlowsPocPhoneAllowed("5492914140370")).toBe(false);
  });

  it("solo autoriza números de la lista", () => {
    vi.stubEnv("WHATSAPP_FLOWS_POC_ALLOWED_PHONES", "0291 15-414-0370");
    expect(isFlowsPocPhoneAllowed("5492914140370")).toBe(true);
    expect(isFlowsPocPhoneAllowed("5491122223333")).toBe(false);
  });
});
