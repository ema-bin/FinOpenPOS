import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  WhatsAppEventDirection,
  WhatsAppProcessingStatus,
} from "@/lib/whatsapp-cloud/types";

export type ClaimInboundResult =
  | { kind: "claimed"; eventId: number }
  | { kind: "duplicate" }
  | { kind: "error"; message: string };

const MESSAGE_TEXT_MAX = 1000;

/** Columnas de la etapa 2. Solo se mandan si vienen, para no romper bases sin la migración. */
type ConversationColumns = {
  contactId?: number | null;
  messageText?: string | null;
};

function conversationColumns(input: ConversationColumns): Record<string, unknown> {
  const row: Record<string, unknown> = {};
  if (input.contactId !== undefined) row.contact_id = input.contactId;
  if (input.messageText !== undefined) {
    row.message_text = input.messageText == null ? null : input.messageText.slice(0, MESSAGE_TEXT_MAX);
  }
  return row;
}

type InsertEventInput = ConversationColumns & {
  clubId: number | null;
  phoneNumberId: string | null;
  waMessageId: string | null;
  direction: WhatsAppEventDirection;
  eventType: string;
  peerWaId?: string | null;
  processingStatus: WhatsAppProcessingStatus;
  resultCode?: string | null;
  errorMessage?: string | null;
};

export async function insertWhatsAppEvent(
  supabase: SupabaseClient,
  input: InsertEventInput
): Promise<number | null> {
  const { data, error } = await supabase
    .from("whatsapp_cloud_events")
    .insert({
      club_id: input.clubId,
      phone_number_id: input.phoneNumberId,
      wa_message_id: input.waMessageId,
      direction: input.direction,
      event_type: input.eventType,
      peer_wa_id: input.peerWaId ?? null,
      processing_status: input.processingStatus,
      result_code: input.resultCode ?? null,
      error_message: input.errorMessage ?? null,
      ...conversationColumns(input),
    })
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("[whatsapp-cloud] no se pudo registrar el evento", {
      direction: input.direction,
      code: error.code,
      message: error.message,
    });
    return null;
  }
  return data?.id != null ? Number(data.id) : null;
}

/**
 * Intenta reclamar un mensaje inbound de forma durable (índice único parcial).
 * Si otro worker ya lo insertó, devuelve duplicate.
 */
export async function claimInboundMessage(
  supabase: SupabaseClient,
  input: ConversationColumns & {
    clubId: number | null;
    phoneNumberId: string;
    waMessageId: string;
    eventType: string;
    peerWaId: string | null;
  }
): Promise<ClaimInboundResult> {
  const { data, error } = await supabase
    .from("whatsapp_cloud_events")
    .insert({
      club_id: input.clubId,
      phone_number_id: input.phoneNumberId,
      wa_message_id: input.waMessageId,
      direction: "inbound",
      event_type: input.eventType,
      peer_wa_id: input.peerWaId,
      processing_status: "accepted",
      ...conversationColumns(input),
    })
    .select("id")
    .maybeSingle();

  if (!error && data?.id != null) {
    return { kind: "claimed", eventId: Number(data.id) };
  }

  if (error?.code === "23505") {
    return { kind: "duplicate" };
  }

  return {
    kind: "error",
    message: error?.message ?? "No se pudo reclamar el mensaje",
  };
}

export async function updateWhatsAppEvent(
  supabase: SupabaseClient,
  eventId: number,
  patch: ConversationColumns & {
    processingStatus: WhatsAppProcessingStatus;
    resultCode?: string | null;
    errorMessage?: string | null;
  }
): Promise<void> {
  const { error } = await supabase
    .from("whatsapp_cloud_events")
    .update({
      processing_status: patch.processingStatus,
      result_code: patch.resultCode ?? null,
      error_message: patch.errorMessage ?? null,
      ...conversationColumns(patch),
    })
    .eq("id", eventId);

  if (error) {
    console.error("[whatsapp-cloud] no se pudo actualizar el evento", {
      eventId,
      code: error.code,
      message: error.message,
    });
  }
}
