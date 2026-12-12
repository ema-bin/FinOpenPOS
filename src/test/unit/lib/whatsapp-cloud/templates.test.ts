import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createWhatsAppTextTemplate,
  listWhatsAppMessageTemplates,
} from "@/lib/whatsapp-cloud/templates";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("whatsapp templates", () => {
  it("lista plantillas de la WABA", async () => {
    vi.stubEnv("WHATSAPP_GRAPH_API_VERSION", "v25.0");
    const fetchImpl = vi.fn(async () =>
      Response.json({
        data: [
          {
            id: "1",
            name: "hello_world",
            language: "en_US",
            status: "APPROVED",
            category: "UTILITY",
          },
        ],
      })
    );

    const result = await listWhatsAppMessageTemplates({
      wabaId: "1473701637577621",
      accessToken: "token",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.templates).toHaveLength(1);
    expect(fetchImpl).toHaveBeenCalledOnce();
    const url = String(fetchImpl.mock.calls[0]?.[0]);
    expect(url).toContain("/v25.0/1473701637577621/message_templates");
  });

  it("exige ejemplos cuando el body tiene variables", async () => {
    const result = await createWhatsAppTextTemplate({
      wabaId: "1",
      accessToken: "token",
      name: "turno_ok",
      language: "es",
      category: "UTILITY",
      bodyText: "Hola {{1}}",
      bodyExamples: [],
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe("examples_required");
  });

  it("crea plantilla de texto con ejemplos", async () => {
    vi.stubEnv("WHATSAPP_GRAPH_API_VERSION", "v25.0");
    const fetchImpl = vi.fn(async (_url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as {
        components: Array<{ example?: { body_text: string[][] } }>;
      };
      expect(body.components[0]?.example?.body_text[0]).toEqual(["Juan"]);
      return Response.json({ id: "99", status: "PENDING" });
    });

    const result = await createWhatsAppTextTemplate({
      wabaId: "1473701637577621",
      accessToken: "token",
      name: "turno_ok",
      language: "es",
      category: "UTILITY",
      bodyText: "Hola {{1}}",
      bodyExamples: ["Juan"],
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.id).toBe("99");
    expect(result.status).toBe("PENDING");
  });
});
