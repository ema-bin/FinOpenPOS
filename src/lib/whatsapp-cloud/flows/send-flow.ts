import { graphRequest } from "@/lib/whatsapp-cloud/graph";
import {
  WHATSAPP_FLOW_MESSAGE_VERSION,
  whatsappFlowsPocMode,
} from "@/lib/whatsapp-cloud/flows/config";
import type { SendTextResult } from "@/lib/whatsapp-cloud/types";

export type SendWhatsAppFlowInput = {
  phoneNumberId: string;
  accessToken: string;
  recipient: string;
  flowId: string;
  flowToken: string;
  buttonText: string;
  body: string;
  header?: string;
  initialScreen: string;
  initialData: Record<string, unknown>;
  mode?: "draft" | "published";
  fetchImpl?: typeof fetch;
};

/** Mensaje interactivo de sesión con botón que abre el Flow. */
export async function sendWhatsAppFlow(input: SendWhatsAppFlowInput): Promise<SendTextResult> {
  const to = input.recipient.replace(/\D/g, "");
  if (!to) return { ok: false, error: "Destinatario inválido", httpStatus: 400 };
  if (!input.flowId) return { ok: false, error: "Flow ID ausente", httpStatus: 400, code: "flow_id_missing" };
  if (!input.accessToken) {
    return { ok: false, error: "Access token ausente", httpStatus: 401, code: "token_missing" };
  }

  const started = Date.now();
  const result = await graphRequest<{ messages?: Array<{ id?: string }> }>({
    path: `${encodeURIComponent(input.phoneNumberId)}/messages`,
    accessToken: input.accessToken,
    method: "POST",
    fetchImpl: input.fetchImpl,
    body: {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to,
      type: "interactive",
      interactive: {
        type: "flow",
        ...(input.header ? { header: { type: "text", text: input.header } } : {}),
        body: { text: input.body },
        action: {
          name: "flow",
          parameters: {
            flow_message_version: WHATSAPP_FLOW_MESSAGE_VERSION,
            flow_id: input.flowId,
            flow_token: input.flowToken,
            flow_cta: input.buttonText,
            mode: input.mode ?? whatsappFlowsPocMode(),
            flow_action: "navigate",
            flow_action_payload: {
              screen: input.initialScreen,
              data: JSON.stringify(input.initialData),
            },
          },
        },
      },
    },
  });

  if (!result.ok) {
    return { ok: false, error: result.error, httpStatus: result.httpStatus, code: result.code };
  }
  console.info("[whatsapp-flows] mensaje Flow enviado", {
    httpStatus: result.httpStatus,
    graphMs: Date.now() - started,
    waMessageId: result.data.messages?.[0]?.id ?? null,
  });
  return { ok: true, waMessageId: result.data.messages?.[0]?.id ?? null, httpStatus: result.httpStatus };
}
