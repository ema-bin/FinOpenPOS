import { randomUUID } from "crypto";
import { processConversationMessage, replyAsText } from "@/lib/whatsapp-cloud/conversation/engine";
import type {
  ContactPreferencesPatch,
  ContactSnapshot,
  ConversationContext,
  ConversationDirectory,
  IncomingMessage,
  OutboundReply,
  PlayerLink,
} from "@/lib/whatsapp-cloud/conversation/types";
import type { BookingDesk } from "@/lib/whatsapp-cloud/booking-desk";
import type { ClaimInboundResult } from "@/lib/whatsapp-cloud/events";
import { phoneMatchKey, waIdToE164 } from "@/lib/whatsapp-cloud/phone";
import { sendWhatsAppReply } from "@/lib/whatsapp-cloud/send-reply";
import type {
  ParsedInboundMessage,
  SendTextResult,
  WhatsAppProcessingStatus,
} from "@/lib/whatsapp-cloud/types";

export type StoredConversation = { id: number; version: number; context: ConversationContext };

/** Persistencia del bot. Implementación real en supabase-store.ts; en tests, en memoria. */
export interface ConversationStore {
  claimInbound(input: {
    phoneNumberId: string;
    waMessageId: string;
    eventType: string;
    peerWaId: string;
    messageText: string | null;
  }): Promise<ClaimInboundResult>;
  touchContact(input: {
    waId: string;
    phoneE164: string | null;
    phoneKey: string | null;
    profileName: string | null;
    inboundAt: string;
  }): Promise<ContactSnapshot>;
  loadConversation(contactId: number): Promise<StoredConversation>;
  /** false si otro mensaje guardó antes (versión distinta). */
  saveConversation(current: StoredConversation, next: ConversationContext): Promise<boolean>;
  updateContactPreferences(contactId: number, patch: ContactPreferencesPatch): Promise<void>;
  savePlayerLink(contactId: number, link: PlayerLink): Promise<void>;
  completeInbound(
    eventId: number,
    patch: {
      processingStatus: WhatsAppProcessingStatus;
      resultCode: string;
      errorMessage?: string | null;
      contactId: number | null;
    }
  ): Promise<void>;
  logOutbound(input: {
    phoneNumberId: string;
    waMessageId: string | null;
    peerWaId: string;
    contactId: number;
    eventType: string;
    messageText: string;
    ok: boolean;
    resultCode: string;
    errorMessage: string | null;
  }): Promise<void>;
}

export type ConversationalDeps = {
  store: ConversationStore;
  directory: ConversationDirectory;
  booking?: BookingDesk;
  phoneNumberId: string;
  accessToken: string;
  contextTtlMinutes: number;
  now?: () => Date;
  newNonce?: () => string;
  sendReply?: (input: Parameters<typeof sendWhatsAppReply>[0]) => Promise<SendTextResult>;
  fetchImpl?: typeof fetch;
  maxAttempts?: number;
};

export type ConversationalResult = {
  status: "duplicate" | "processed" | "failed";
  repliesSent: number;
};

export function toIncomingMessage(message: ParsedInboundMessage): IncomingMessage {
  if (message.type === "text") {
    return { kind: "text", text: message.textBody, replyId: null };
  }
  if (message.type === "interactive" || message.type === "button") {
    return message.replyId
      ? { kind: "interactive", text: message.textBody, replyId: message.replyId }
      : { kind: "text", text: message.textBody, replyId: null };
  }
  return { kind: "unsupported", text: null, replyId: null };
}

function inboundDate(timestamp: string | null, fallback: Date): string {
  const seconds = Number(timestamp);
  if (!Number.isFinite(seconds) || seconds <= 0) return fallback.toISOString();
  const date = new Date(seconds * 1000);
  // Un reloj desfasado no puede adelantar la ventana de atención.
  return date.getTime() > fallback.getTime() ? fallback.toISOString() : date.toISOString();
}

function defaultNonce(): string {
  return randomUUID().replace(/-/g, "").slice(0, 8);
}

/**
 * Recepción → identificación del contacto → contexto → motor → persistencia → envío.
 * Idempotente por wa_message_id. Mensajes simultáneos del mismo contacto se
 * serializan con control optimista: el que pierde recalcula sobre el estado nuevo.
 */
export async function handleConversationalMessage(
  message: ParsedInboundMessage,
  deps: ConversationalDeps
): Promise<ConversationalResult> {
  const now = deps.now ?? (() => new Date());
  const { store } = deps;
  const incoming = toIncomingMessage(message);

  const claim = await store.claimInbound({
    phoneNumberId: message.phoneNumberId,
    waMessageId: message.waMessageId,
    eventType: message.type,
    peerWaId: message.fromWaId,
    messageText: message.textBody,
  });
  if (claim.kind === "duplicate") return { status: "duplicate", repliesSent: 0 };
  if (claim.kind === "error") {
    console.error("[whatsapp-cloud] claim falló", claim.message);
    return { status: "failed", repliesSent: 0 };
  }

  let contactId: number | null = null;
  try {
    const contact = await store.touchContact({
      waId: message.fromWaId,
      phoneE164: waIdToE164(message.fromWaId),
      phoneKey: phoneMatchKey(message.fromWaId),
      profileName: message.contactName,
      inboundAt: inboundDate(message.timestamp, now()),
    });
    contactId = contact.id;

    const attempts = deps.maxAttempts ?? 3;
    let result: Awaited<ReturnType<typeof processConversationMessage>> | null = null;
    for (let attempt = 0; attempt < attempts && !result; attempt++) {
      const stored = await store.loadConversation(contact.id);
      const candidate = await processConversationMessage(
        { contact, context: stored.context, message: incoming, now: now() },
        {
          directory: deps.directory,
          booking: deps.booking,
          newNonce: deps.newNonce ?? defaultNonce,
          contextTtlMinutes: deps.contextTtlMinutes,
        }
      );
      if (await store.saveConversation(stored, candidate.context)) result = candidate;
    }

    if (!result) {
      await store.completeInbound(claim.eventId, {
        processingStatus: "failed",
        resultCode: "context_conflict",
        contactId,
      });
      return { status: "failed", repliesSent: 0 };
    }

    if (result.preferences) await store.updateContactPreferences(contact.id, result.preferences);
    if (result.playerLink) await store.savePlayerLink(contact.id, result.playerLink);

    const repliesSent = await sendReplies(result.replies, contact.id, message.fromWaId, deps);
    const trace = `${result.transition.from}->${result.transition.to}:${result.outcome}`;
    const allSent = repliesSent === result.replies.length;
    await store.completeInbound(claim.eventId, {
      processingStatus: allSent ? "processed" : "failed",
      resultCode: allSent ? trace : `send_failed:${trace}`,
      contactId,
    });
    return { status: allSent ? "processed" : "failed", repliesSent };
  } catch (error) {
    console.error("[whatsapp-cloud] error en la conversación", error);
    await store.completeInbound(claim.eventId, {
      processingStatus: "failed",
      resultCode: "conversation_error",
      errorMessage: error instanceof Error ? error.message : "error",
      contactId,
    });
    return { status: "failed", repliesSent: 0 };
  }
}

async function sendReplies(
  replies: OutboundReply[],
  contactId: number,
  toWaId: string,
  deps: ConversationalDeps
): Promise<number> {
  const send = deps.sendReply ?? sendWhatsAppReply;
  let sent = 0;
  for (const reply of replies) {
    const result = await send({
      phoneNumberId: deps.phoneNumberId,
      accessToken: deps.accessToken,
      toWaId,
      reply,
      fetchImpl: deps.fetchImpl,
    });
    await deps.store.logOutbound({
      phoneNumberId: deps.phoneNumberId,
      waMessageId: result.ok ? result.waMessageId : null,
      peerWaId: toWaId,
      contactId,
      eventType: reply.kind === "text" ? "text" : `interactive:${reply.kind}`,
      messageText: replyAsText(reply),
      ok: result.ok,
      resultCode: result.ok ? "bot_reply" : result.code ?? "send_failed",
      errorMessage: result.ok ? null : result.error,
    });
    if (!result.ok) break;
    sent += 1;
  }
  return sent;
}
