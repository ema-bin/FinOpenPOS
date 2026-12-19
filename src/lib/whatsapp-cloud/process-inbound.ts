import type { SupabaseClient } from "@supabase/supabase-js";
import {
  findWhatsAppAccountByPhoneNumberId,
  isAccountReadyForInbound,
  resolveAccessToken,
} from "@/lib/whatsapp-cloud/accounts";
import {
  claimInboundMessage,
  insertWhatsAppEvent,
  updateWhatsAppEvent,
} from "@/lib/whatsapp-cloud/events";
import type { ParsedInboundMessage, ParsedStatusUpdate } from "@/lib/whatsapp-cloud/types";
import { TEST_AUTO_REPLY, sendWhatsAppTextMessage } from "@/lib/whatsapp-cloud/send-text";
import {
  whatsappAccessToken,
  whatsappCentralPhoneNumberId,
  whatsappContextTtlMinutes,
  whatsappConversationsAllowlist,
  whatsappConversationsMode,
} from "@/lib/whatsapp-cloud/config";
import {
  handleConversationalMessage,
  type ConversationalDeps,
} from "@/lib/whatsapp-cloud/conversation/pipeline";
import { createSupabaseDirectory } from "@/lib/whatsapp-cloud/conversation/supabase-directory";
import { createSupabaseBookingDesk } from "@/lib/whatsapp-cloud/supabase-booking-desk";
import { createSupabaseConversationStore } from "@/lib/whatsapp-cloud/conversation/supabase-store";
import { phoneMatchKey } from "@/lib/whatsapp-cloud/phone";
import { handleFlowsPocMessage, recordFlowsPocStatus } from "@/lib/whatsapp-cloud/flows/inbound";

/**
 * El bot conversacional atiende solo el número central y según
 * WHATSAPP_CONVERSATIONS_MODE (off | allowlist | on).
 */
export function shouldUseConversations(message: ParsedInboundMessage): boolean {
  const central = whatsappCentralPhoneNumberId();
  if (!central || message.phoneNumberId !== central) return false;
  const mode = whatsappConversationsMode();
  if (mode === "on") return true;
  if (mode !== "allowlist") return false;
  const key = phoneMatchKey(message.fromWaId);
  return whatsappConversationsAllowlist().some(
    (entry) => entry === message.fromWaId || (key != null && phoneMatchKey(entry) === key)
  );
}

function conversationalDeps(
  supabase: SupabaseClient,
  overrides: Partial<ConversationalDeps> | undefined,
  fetchImpl: typeof fetch | undefined
): ConversationalDeps {
  return {
    store: createSupabaseConversationStore(supabase),
    directory: createSupabaseDirectory(supabase),
    booking: createSupabaseBookingDesk(supabase),
    phoneNumberId: whatsappCentralPhoneNumberId(),
    accessToken: whatsappAccessToken(),
    contextTtlMinutes: whatsappContextTtlMinutes(),
    fetchImpl,
    ...overrides,
  };
}

export type ProcessWebhookResult = {
  messagesHandled: number;
  statusesHandled: number;
  repliesSent: number;
  duplicates: number;
  skipped: number;
};

/**
 * Procesa mensajes y statuses ya parseados.
 * Idempotente por wa_message_id (inbound).
 * Número central con el bot activo: conversación (selección de complejo).
 * Resto: respuesta automática solo si is_test_mode y mensaje de texto.
 */
export async function processWhatsAppWebhookPayload(
  supabase: SupabaseClient,
  input: {
    messages: ParsedInboundMessage[];
    statuses: ParsedStatusUpdate[];
    fetchImpl?: typeof fetch;
    conversations?: Partial<ConversationalDeps>;
  }
): Promise<ProcessWebhookResult> {
  const result: ProcessWebhookResult = {
    messagesHandled: 0,
    statusesHandled: 0,
    repliesSent: 0,
    duplicates: 0,
    skipped: 0,
  };

  for (const status of input.statuses) {
    await insertWhatsAppEvent(supabase, {
      clubId: null,
      phoneNumberId: status.phoneNumberId,
      waMessageId: status.waMessageId,
      direction: "status",
      eventType: `status:${status.status}`,
      peerWaId: status.recipientId,
      processingStatus: "skipped",
      resultCode: "status_notification",
    });
    try {
      await recordFlowsPocStatus(supabase, status);
    } catch (error) {
      console.error("[whatsapp-flows] no se pudo registrar el status", error);
    }
    result.statusesHandled += 1;
  }

  for (const message of input.messages) {
    result.messagesHandled += 1;

    try {
      const flows = await handleFlowsPocMessage(supabase, message, { fetchImpl: input.fetchImpl });
      if (flows.handled) {
        if (flows.duplicate) result.duplicates += 1;
        if (flows.failed && flows.repliesSent === 0) result.skipped += 1;
        result.repliesSent += flows.repliesSent;
        continue;
      }
    } catch (error) {
      console.error("[whatsapp-flows] error en la prueba", error);
    }

    if (shouldUseConversations(message)) {
      const outcome = await handleConversationalMessage(
        message,
        conversationalDeps(supabase, input.conversations, input.fetchImpl)
      );
      if (outcome.status === "duplicate") result.duplicates += 1;
      if (outcome.status === "failed" && outcome.repliesSent === 0) result.skipped += 1;
      result.repliesSent += outcome.repliesSent;
      continue;
    }

    let account;
    try {
      account = await findWhatsAppAccountByPhoneNumberId(supabase, message.phoneNumberId);
    } catch (error) {
      await insertWhatsAppEvent(supabase, {
        clubId: null,
        phoneNumberId: message.phoneNumberId,
        waMessageId: null,
        direction: "inbound",
        eventType: message.type,
        peerWaId: message.fromWaId,
        processingStatus: "failed",
        resultCode: "account_lookup_failed",
        errorMessage: error instanceof Error ? error.message : "lookup failed",
      });
      result.skipped += 1;
      continue;
    }

    if (!account) {
      // No guardar wa_message_id: no debe bloquear el claim si después se asocia el número.
      await insertWhatsAppEvent(supabase, {
        clubId: null,
        phoneNumberId: message.phoneNumberId,
        waMessageId: null,
        direction: "inbound",
        eventType: message.type,
        peerWaId: message.fromWaId,
        processingStatus: "skipped",
        resultCode: "unknown_phone_number_id",
        errorMessage: `wa_message_id=${message.waMessageId}`,
      });
      console.info("[whatsapp-cloud] phone_number_id sin club", {
        phoneNumberId: message.phoneNumberId,
      });
      result.skipped += 1;
      continue;
    }

    if (!isAccountReadyForInbound(account)) {
      await insertWhatsAppEvent(supabase, {
        clubId: account.club_id,
        phoneNumberId: message.phoneNumberId,
        waMessageId: null,
        direction: "inbound",
        eventType: message.type,
        peerWaId: message.fromWaId,
        processingStatus: "skipped",
        resultCode: "integration_disabled",
        errorMessage: `wa_message_id=${message.waMessageId}`,
      });
      result.skipped += 1;
      continue;
    }

    const claim = await claimInboundMessage(supabase, {
      clubId: account.club_id,
      phoneNumberId: message.phoneNumberId,
      waMessageId: message.waMessageId,
      eventType: message.type,
      peerWaId: message.fromWaId,
    });

    if (claim.kind === "duplicate") {
      result.duplicates += 1;
      continue;
    }
    if (claim.kind === "error") {
      console.error("[whatsapp-cloud] claim falló", claim.message);
      result.skipped += 1;
      continue;
    }

    if (!(account.is_test_mode && message.type === "text" && message.textBody)) {
      await updateWhatsAppEvent(supabase, claim.eventId, {
        processingStatus: "processed",
        resultCode: account.is_test_mode ? "no_auto_reply" : "accepted_no_bot",
      });
      continue;
    }

    let token: string;
    try {
      token = resolveAccessToken(account);
    } catch (error) {
      const messageText = error instanceof Error ? error.message : "token error";
      await updateWhatsAppEvent(supabase, claim.eventId, {
        processingStatus: "failed",
        resultCode: "token_resolve_failed",
        errorMessage: messageText,
      });
      continue;
    }

    const send = await sendWhatsAppTextMessage({
      phoneNumberId: account.phone_number_id,
      accessToken: token,
      toWaId: message.fromWaId,
      body: TEST_AUTO_REPLY,
      fetchImpl: input.fetchImpl,
    });

    await insertWhatsAppEvent(supabase, {
      clubId: account.club_id,
      phoneNumberId: account.phone_number_id,
      waMessageId: send.ok ? send.waMessageId : null,
      direction: "outbound",
      eventType: "text",
      peerWaId: message.fromWaId,
      processingStatus: send.ok ? "processed" : "failed",
      resultCode: send.ok ? "test_auto_reply" : send.code ?? "send_failed",
      errorMessage: send.ok ? null : send.error,
    });

    await updateWhatsAppEvent(supabase, claim.eventId, {
      processingStatus: send.ok ? "processed" : "failed",
      resultCode: send.ok ? "test_auto_reply" : send.code ?? "send_failed",
      errorMessage: send.ok ? null : send.error,
    });

    if (send.ok) result.repliesSent += 1;
  }

  return result;
}
