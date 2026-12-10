import { graphMessagesUrl } from "@/lib/whatsapp-cloud/config";
import type { SendTextResult } from "@/lib/whatsapp-cloud/types";

export type SendTextMessageInput = {
  phoneNumberId: string;
  accessToken: string;
  toWaId: string;
  body: string;
  fetchImpl?: typeof fetch;
};

/**
 * Envía un mensaje de texto por WhatsApp Cloud API.
 * Desacoplado de la lógica de negocio del club.
 */
export async function sendWhatsAppTextMessage(
  input: SendTextMessageInput
): Promise<SendTextResult> {
  const to = input.toWaId.replace(/\D/g, "");
  const body = input.body.trim();
  if (!to) return { ok: false, error: "Destinatario inválido", httpStatus: 400 };
  if (!body) return { ok: false, error: "Mensaje vacío", httpStatus: 400 };
  if (!input.accessToken) {
    return { ok: false, error: "Access token ausente", httpStatus: 401, code: "token_missing" };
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
        type: "text",
        text: { body },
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
    error?: { message?: string; code?: number; type?: string; error_subcode?: number };
  };

  if (!response.ok) {
    const message = payload.error?.message ?? `Meta respondió ${response.status}`;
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

export const TEST_AUTO_REPLY =
  "¡Hola! Soy el asistente de prueba de PadelCentral. Recibimos correctamente tu mensaje.";
