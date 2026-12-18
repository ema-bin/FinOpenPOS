import { graphRequest } from "@/lib/whatsapp-cloud/graph";
import type { OutboundReply } from "@/lib/whatsapp-cloud/conversation/types";
import type { SendTextResult } from "@/lib/whatsapp-cloud/types";

function payloadFor(to: string, reply: OutboundReply): Record<string, unknown> {
  const base = { messaging_product: "whatsapp", recipient_type: "individual", to };
  if (reply.kind === "text") {
    return { ...base, type: "text", text: { body: reply.body } };
  }
  if (reply.kind === "buttons") {
    return {
      ...base,
      type: "interactive",
      interactive: {
        type: "button",
        body: { text: reply.body },
        action: {
          buttons: reply.buttons.map((button) => ({
            type: "reply",
            reply: { id: button.id, title: button.title },
          })),
        },
      },
    };
  }
  return {
    ...base,
    type: "interactive",
    interactive: {
      type: "list",
      body: { text: reply.body },
      action: {
        button: reply.buttonLabel,
        sections: [
          {
            rows: reply.rows.map((row) => ({
              id: row.id,
              title: row.title,
              ...(row.description ? { description: row.description } : {}),
            })),
          },
        ],
      },
    },
  };
}

/** Envía texto, botones o lista por WhatsApp Cloud API. */
export async function sendWhatsAppReply(input: {
  phoneNumberId: string;
  accessToken: string;
  toWaId: string;
  reply: OutboundReply;
  fetchImpl?: typeof fetch;
}): Promise<SendTextResult> {
  const to = input.toWaId.replace(/\D/g, "");
  if (!to) return { ok: false, error: "Destinatario inválido", httpStatus: 400 };

  const result = await graphRequest<{ messages?: Array<{ id?: string }> }>({
    path: `${encodeURIComponent(input.phoneNumberId)}/messages`,
    accessToken: input.accessToken,
    method: "POST",
    body: payloadFor(to, input.reply),
    fetchImpl: input.fetchImpl,
  });

  if (!result.ok) {
    return { ok: false, error: result.error, httpStatus: result.httpStatus, code: result.code };
  }
  return { ok: true, waMessageId: result.data.messages?.[0]?.id ?? null, httpStatus: result.httpStatus };
}
