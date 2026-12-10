import { describe, expect, it } from "vitest";
import { parseWhatsAppWebhookPayload } from "@/lib/whatsapp-cloud/parse-webhook";

const sample = {
  object: "whatsapp_business_account",
  entry: [
    {
      id: "1473701637577621",
      changes: [
        {
          value: {
            messaging_product: "whatsapp",
            metadata: {
              display_phone_number: "15556374804",
              phone_number_id: "1521276641064474",
            },
            contacts: [{ profile: { name: "Usuario" }, wa_id: "549111" }],
            messages: [
              {
                from: "549111",
                id: "wamid.1",
                timestamp: "1796861455",
                text: { body: "Hola" },
                type: "text",
              },
              {
                from: "549111",
                id: "wamid.2",
                timestamp: "1796861456",
                type: "image",
                image: { id: "img1" },
              },
            ],
            statuses: [
              {
                id: "wamid.out",
                status: "delivered",
                timestamp: "1796861457",
                recipient_id: "549111",
              },
            ],
            weird_future_field: { ok: true },
          },
          field: "messages",
        },
      ],
    },
  ],
};

describe("parseWhatsAppWebhookPayload", () => {
  it("extrae varios mensajes y statuses y tolera campos desconocidos", () => {
    const parsed = parseWhatsAppWebhookPayload(sample);
    expect(parsed.messages).toHaveLength(2);
    expect(parsed.messages[0]).toMatchObject({
      phoneNumberId: "1521276641064474",
      waMessageId: "wamid.1",
      fromWaId: "549111",
      type: "text",
      textBody: "Hola",
      contactName: "Usuario",
    });
    expect(parsed.messages[1].type).toBe("image");
    expect(parsed.messages[1].textBody).toBeNull();
    expect(parsed.statuses).toHaveLength(1);
    expect(parsed.statuses[0].status).toBe("delivered");
  });

  it("devuelve vacío ante payload inválido", () => {
    expect(parseWhatsAppWebhookPayload(null)).toEqual({ messages: [], statuses: [] });
    expect(parseWhatsAppWebhookPayload({})).toEqual({ messages: [], statuses: [] });
  });
});
