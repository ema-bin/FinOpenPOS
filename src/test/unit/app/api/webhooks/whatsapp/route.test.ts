import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { signWhatsAppBody } from "@/lib/whatsapp-cloud/signature";

vi.mock("@/lib/supabase/service", () => ({
  createServiceClient: vi.fn(),
}));

vi.mock("@/lib/whatsapp-cloud/process-inbound", () => ({
  processWhatsAppWebhookPayload: vi.fn().mockResolvedValue({
    messagesHandled: 1,
    statusesHandled: 0,
    repliesSent: 1,
    duplicates: 0,
    skipped: 0,
  }),
}));

import { createServiceClient } from "@/lib/supabase/service";
import { processWhatsAppWebhookPayload } from "@/lib/whatsapp-cloud/process-inbound";
import { GET, POST } from "@/app/api/webhooks/whatsapp/route";

const SECRET = "unit-app-secret";
const VERIFY = "unit-verify-token";

describe("/api/webhooks/whatsapp", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("WHATSAPP_APP_SECRET", SECRET);
    vi.stubEnv("WHATSAPP_WEBHOOK_VERIFY_TOKEN", VERIFY);
    vi.mocked(createServiceClient).mockReturnValue({} as never);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("GET verificación exitosa", async () => {
    const url =
      "http://localhost/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=unit-verify-token&hub.challenge=12345";
    const res = await GET(new Request(url));
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("12345");
  });

  it("GET con verify token incorrecto → 403", async () => {
    const url =
      "http://localhost/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=1";
    const res = await GET(new Request(url));
    expect(res.status).toBe(403);
  });

  it("GET con parámetros inválidos → 403", async () => {
    const res = await GET(new Request("http://localhost/api/webhooks/whatsapp"));
    expect(res.status).toBe(403);
  });

  it("POST con firma válida procesa el payload", async () => {
    const body = JSON.stringify({
      object: "whatsapp_business_account",
      entry: [
        {
          changes: [
            {
              value: {
                metadata: { phone_number_id: "1521276641064474" },
                messages: [
                  {
                    from: "549111",
                    id: "wamid.1",
                    type: "text",
                    text: { body: "Hola" },
                  },
                ],
              },
            },
          ],
        },
      ],
    });
    const res = await POST(
      new Request("http://localhost/api/webhooks/whatsapp", {
        method: "POST",
        headers: { "X-Hub-Signature-256": signWhatsAppBody(body, SECRET) },
        body,
      })
    );
    expect(res.status).toBe(200);
    expect(processWhatsAppWebhookPayload).toHaveBeenCalled();
  });

  it("POST con firma inválida → 403", async () => {
    const body = "{}";
    const res = await POST(
      new Request("http://localhost/api/webhooks/whatsapp", {
        method: "POST",
        headers: { "X-Hub-Signature-256": "sha256=00" },
        body,
      })
    );
    expect(res.status).toBe(403);
    expect(processWhatsAppWebhookPayload).not.toHaveBeenCalled();
  });

  it("POST sin firma → 403", async () => {
    const res = await POST(
      new Request("http://localhost/api/webhooks/whatsapp", {
        method: "POST",
        body: "{}",
      })
    );
    expect(res.status).toBe(403);
  });
});
