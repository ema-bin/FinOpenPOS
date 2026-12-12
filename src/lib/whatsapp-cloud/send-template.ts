import { graphMessagesUrl } from "@/lib/whatsapp-cloud/config";
import type { SendTextResult } from "@/lib/whatsapp-cloud/types";

export type TemplateBodyParameter = { type: "text"; text: string };

export type SendTemplateMessageInput = {
  phoneNumberId: string;
  accessToken: string;
  toWaId: string;
  templateName: string;
  languageCode: string;
  /** Parámetros del BODY en orden {{1}}, {{2}}, ... */
  bodyParameters?: TemplateBodyParameter[];
  fetchImpl?: typeof fetch;
};

/**
 * Envía un mensaje de plantilla por WhatsApp Cloud API.
 * Requiere plantilla aprobada (fuera de la ventana de 24h o para primer contacto).
 */
export async function sendWhatsAppTemplateMessage(
  input: SendTemplateMessageInput
): Promise<SendTextResult> {
  const to = input.toWaId.replace(/\D/g, "");
  const name = input.templateName.trim();
  const languageCode = input.languageCode.trim();
  if (!to) return { ok: false, error: "Destinatario inválido", httpStatus: 400 };
  if (!name) return { ok: false, error: "Nombre de plantilla requerido", httpStatus: 400 };
  if (!languageCode) return { ok: false, error: "Idioma de plantilla requerido", httpStatus: 400 };
  if (!input.accessToken) {
    return { ok: false, error: "Access token ausente", httpStatus: 401, code: "token_missing" };
  }

  const template: Record<string, unknown> = {
    name,
    language: { code: languageCode },
  };

  const bodyParameters = input.bodyParameters ?? [];
  if (bodyParameters.length > 0) {
    template.components = [
      {
        type: "body",
        parameters: bodyParameters.map((parameter) => ({
          type: "text",
          text: parameter.text,
        })),
      },
    ];
  }

  const fetchImpl = input.fetchImpl ?? fetch;
  let response: Response;
  try {
    response = await fetchImpl(graphMessagesUrl(input.phoneNumberId), {
      method: "POST",
      headers: {
        Authorization: `Bearer ${input.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to,
        type: "template",
        template,
      }),
    });
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Error de red con Meta",
      httpStatus: 0,
      code: "network",
    };
  }

  const payload = (await response.json().catch(() => ({}))) as {
    messages?: Array<{ id?: string }>;
    error?: { message?: string; code?: number; type?: string; error_user_msg?: string };
  };

  if (!response.ok) {
    const message =
      payload.error?.error_user_msg ||
      payload.error?.message ||
      `Meta respondió ${response.status}`;
    const code =
      response.status === 401 || response.status === 403
        ? "token_invalid"
        : payload.error?.type ?? `http_${response.status}`;
    return {
      ok: false,
      error: message,
      httpStatus: response.status,
      code,
    };
  }

  return {
    ok: true,
    waMessageId: payload.messages?.[0]?.id ?? null,
    httpStatus: response.status,
  };
}
