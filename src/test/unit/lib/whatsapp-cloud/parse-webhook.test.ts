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

  it("extrae el id de respuestas a botones, listas y quick replies", () => {
    const payload = (messages: unknown[]) => ({
      entry: [{ changes: [{ value: { metadata: { phone_number_id: "central" }, contacts: [], messages } }] }],
    });
    const parsed = parseWhatsAppWebhookPayload(
      payload([
        { from: "549111", id: "w1", type: "interactive", interactive: { type: "button_reply", button_reply: { id: "n1|continue", title: "Continuar acá" } } },
        { from: "549111", id: "w2", type: "interactive", interactive: { type: "list_reply", list_reply: { id: "n2|club:5", title: "Cuyo Padel" } } },
        { from: "549111", id: "w3", type: "button", button: { payload: "quick", text: "Sí" } },
      ])
    );
    expect(parsed.messages.map((message) => [message.type, message.replyId, message.textBody])).toEqual([
      ["interactive", "n1|continue", "Continuar acá"],
      ["interactive", "n2|club:5", "Cuyo Padel"],
      ["button", "quick", "Sí"],
    ]);
  });

  it("extrae nfm_reply y pricing de statuses", () => {
    const parsed = parseWhatsAppWebhookPayload({
      entry: [{
        changes: [{
          value: {
            metadata: { phone_number_id: "central" },
            messages: [{
              from: "549111",
              id: "wamid.nfm",
              type: "interactive",
              interactive: {
                type: "nfm_reply",
                nfm_reply: { name: "flow", body: "Sent", response_json: "{\"flow_token\":\"abc\"}" },
              },
            }],
            statuses: [{
              id: "wamid.out",
              status: "delivered",
              recipient_id: "549111",
              pricing: { billable: false, pricing_model: "CBP", category: "service", type: "free_customer_service" },
            }],
          },
        }],
      }],
    });
    expect(parsed.messages[0].nfmReply?.responseJson).toContain("abc");
    expect(parsed.statuses[0].pricing).toMatchObject({ billable: false, category: "service" });
  });

  it("devuelve vacío ante payload inválido", () => {
    expect(parseWhatsAppWebhookPayload(null)).toEqual({ messages: [], statuses: [] });
    expect(parseWhatsAppWebhookPayload({})).toEqual({ messages: [], statuses: [] });
  });
});
