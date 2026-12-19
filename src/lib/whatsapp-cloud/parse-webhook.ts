import type { ParsedInboundMessage, ParsedStatusUpdate } from "@/lib/whatsapp-cloud/types";

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function textOf(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed || null;
}

/** Respuesta a botón o lista (interactive) o quick reply de plantilla (button). */
function nfmReplyOf(
  type: string,
  messageObj: Record<string, unknown>
): { name: string | null; body: string | null; responseJson: string | null } | null {
  if (type !== "interactive") return null;
  const interactive = asRecord(messageObj.interactive);
  if (textOf(interactive?.type) !== "nfm_reply") return null;
  const reply = asRecord(interactive?.nfm_reply);
  if (!reply) return null;
  return {
    name: textOf(reply.name),
    body: textOf(reply.body),
    responseJson: typeof reply.response_json === "string" ? reply.response_json : null,
  };
}

function pricingOf(statusObj: Record<string, unknown>) {
  const pricing = asRecord(statusObj.pricing);
  if (!pricing) return null;
  return {
    billable: typeof pricing.billable === "boolean" ? pricing.billable : null,
    pricingModel: textOf(pricing.pricing_model),
    category: textOf(pricing.category),
    type: textOf(pricing.type),
  };
}

function replyOf(
  type: string,
  messageObj: Record<string, unknown>
): { id: string | null; title: string | null } | null {
  if (type === "interactive") {
    const interactive = asRecord(messageObj.interactive);
    const chosen = asRecord(interactive?.button_reply) ?? asRecord(interactive?.list_reply);
    if (!chosen) return null;
    return { id: textOf(chosen.id), title: textOf(chosen.title) };
  }
  if (type === "button") {
    const button = asRecord(messageObj.button);
    if (!button) return null;
    return { id: textOf(button.payload), title: textOf(button.text) };
  }
  return null;
}

/**
 * Extrae mensajes y statuses de un payload de WhatsApp Cloud API.
 * Tolera campos desconocidos y estructuras parciales.
 */
export function parseWhatsAppWebhookPayload(payload: unknown): {
  messages: ParsedInboundMessage[];
  statuses: ParsedStatusUpdate[];
} {
  const messages: ParsedInboundMessage[] = [];
  const statuses: ParsedStatusUpdate[] = [];
  const root = asRecord(payload);
  if (!root) return { messages, statuses };

  for (const entry of asArray(root.entry)) {
    const entryObj = asRecord(entry);
    if (!entryObj) continue;
    for (const change of asArray(entryObj.changes)) {
      const changeObj = asRecord(change);
      if (!changeObj) continue;
      const value = asRecord(changeObj.value);
      if (!value) continue;
      const metadata = asRecord(value.metadata);
      const phoneNumberId = textOf(metadata?.phone_number_id);
      if (!phoneNumberId) continue;
      const displayPhoneNumber = textOf(metadata?.display_phone_number);

      const contactsByWaId = new Map<string, string | null>();
      for (const contact of asArray(value.contacts)) {
        const contactObj = asRecord(contact);
        const waId = textOf(contactObj?.wa_id);
        if (!waId) continue;
        const profile = asRecord(contactObj?.profile);
        contactsByWaId.set(waId, textOf(profile?.name));
      }

      for (const message of asArray(value.messages)) {
        const messageObj = asRecord(message);
        if (!messageObj) continue;
        const waMessageId = textOf(messageObj.id);
        const fromWaId = textOf(messageObj.from);
        if (!waMessageId || !fromWaId) continue;
        const type = textOf(messageObj.type) ?? "unknown";
        const text = asRecord(messageObj.text);
        const reply = replyOf(type, messageObj);
        const nfmReply = nfmReplyOf(type, messageObj);
        messages.push({
          phoneNumberId,
          displayPhoneNumber,
          waMessageId,
          fromWaId,
          type,
          textBody: type === "text" ? textOf(text?.body) : nfmReply?.body ?? reply?.title ?? null,
          timestamp: textOf(messageObj.timestamp),
          contactName: contactsByWaId.get(fromWaId) ?? null,
          replyId: reply?.id ?? null,
          nfmReply,
        });
      }

      for (const status of asArray(value.statuses)) {
        const statusObj = asRecord(status);
        if (!statusObj) continue;
        const waMessageId = textOf(statusObj.id);
        const statusValue = textOf(statusObj.status);
        if (!waMessageId || !statusValue) continue;
        statuses.push({
          phoneNumberId,
          waMessageId,
          status: statusValue,
          recipientId: textOf(statusObj.recipient_id),
          timestamp: textOf(statusObj.timestamp),
          pricing: pricingOf(statusObj),
        });
      }
    }
  }

  return { messages, statuses };
}
