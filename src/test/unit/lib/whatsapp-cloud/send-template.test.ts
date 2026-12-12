import { afterEach, describe, expect, it, vi } from "vitest";
import { sendWhatsAppTemplateMessage } from "@/lib/whatsapp-cloud/send-template";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("sendWhatsAppTemplateMessage", () => {
  it("envía plantilla con parámetros de body", async () => {
    vi.stubEnv("WHATSAPP_GRAPH_API_VERSION", "v25.0");
    const fetchImpl = vi.fn(async (_url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as {
        type: string;
        to: string;
        template: { name: string; components?: unknown[] };
      };
      expect(body.type).toBe("template");
      expect(body.to).toBe("5492914140370");
      expect(body.template.name).toBe("hello_world");
      expect(body.template.components).toHaveLength(1);
      return Response.json({ messages: [{ id: "wamid.x" }] });
    });

    const result = await sendWhatsAppTemplateMessage({
      phoneNumberId: "1521276641064474",
      accessToken: "token",
      toWaId: "+54 9 291 414-0370",
      templateName: "hello_world",
      languageCode: "en_US",
      bodyParameters: [{ type: "text", text: "Juan" }],
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.waMessageId).toBe("wamid.x");
  });

  it("propaga error real de Meta", async () => {
    vi.stubEnv("WHATSAPP_GRAPH_API_VERSION", "v25.0");
    const fetchImpl = vi.fn(async () =>
      Response.json(
        {
          error: {
            message: "(#131030) Recipient phone number not in allowed list",
            type: "OAuthException",
            code: 131030,
          },
        },
        { status: 400 }
      )
    );

    const result = await sendWhatsAppTemplateMessage({
      phoneNumberId: "1",
      accessToken: "token",
      toWaId: "5492914140370",
      templateName: "hello_world",
      languageCode: "en_US",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toContain("131030");
  });
});
