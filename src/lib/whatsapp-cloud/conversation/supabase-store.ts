import type { SupabaseClient } from "@supabase/supabase-js";
import {
  claimInboundMessage,
  insertWhatsAppEvent,
  updateWhatsAppEvent,
} from "@/lib/whatsapp-cloud/events";
import type { ConversationStore, StoredConversation } from "@/lib/whatsapp-cloud/conversation/pipeline";
import {
  EMPTY_CONTEXT,
  isConversationState,
  type ContactSnapshot,
  type ConversationContext,
  type FlowData,
} from "@/lib/whatsapp-cloud/conversation/types";

const CONVERSATION_COLUMNS =
  "id, version, state, active_club_id, active_city, active_province, active_player_id, flow_data, last_activity_at, context_expires_at";

function numberOrNull(value: unknown): number | null {
  const parsed = Number(value);
  return value != null && Number.isFinite(parsed) ? parsed : null;
}

function textOrNull(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function flowOf(value: unknown): FlowData {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as FlowData) : {};
}

export function contactFromRow(row: Record<string, unknown>): ContactSnapshot {
  return {
    id: Number(row.id),
    waId: String(row.wa_id),
    phoneKey: textOrNull(row.phone_key),
    profileName: textOrNull(row.profile_name),
    lastClubId: numberOrNull(row.last_club_id),
    favoriteClubId: numberOrNull(row.favorite_club_id),
    lastCity: textOrNull(row.last_city),
    lastProvince: textOrNull(row.last_province),
    lastInboundAt: textOrNull(row.last_inbound_at),
  };
}

export function conversationFromRow(row: Record<string, unknown>): StoredConversation {
  const context: ConversationContext = {
    state: isConversationState(row.state) ? row.state : "INITIAL",
    activeClubId: numberOrNull(row.active_club_id),
    activeCity: textOrNull(row.active_city),
    activeProvince: textOrNull(row.active_province),
    activePlayerId: numberOrNull(row.active_player_id),
    flow: flowOf(row.flow_data),
    lastActivityAt: textOrNull(row.last_activity_at),
    expiresAt: textOrNull(row.context_expires_at),
  };
  return { id: Number(row.id), version: Number(row.version ?? 0), context };
}

export function conversationToRow(context: ConversationContext) {
  return {
    state: context.state,
    active_club_id: context.activeClubId,
    active_city: context.activeCity,
    active_province: context.activeProvince,
    active_player_id: context.activePlayerId,
    flow_data: context.flow,
    last_activity_at: context.lastActivityAt,
    context_expires_at: context.expiresAt,
  };
}

/** Deja la conversación en el estado inicial sin tocar contacto ni historial. */
export async function resetConversationContext(supabase: SupabaseClient, contactId: number) {
  const { data, error } = await supabase
    .from("whatsapp_conversations")
    .select("id, version")
    .eq("contact_id", contactId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return;
  const { error: updateError } = await supabase
    .from("whatsapp_conversations")
    .update({
      ...conversationToRow(EMPTY_CONTEXT),
      version: Number(data.version ?? 0) + 1,
      updated_at: new Date().toISOString(),
    })
    .eq("id", data.id);
  if (updateError) throw new Error(updateError.message);
}

export function createSupabaseConversationStore(supabase: SupabaseClient): ConversationStore {
  return {
    claimInbound(input) {
      return claimInboundMessage(supabase, {
        clubId: null,
        phoneNumberId: input.phoneNumberId,
        waMessageId: input.waMessageId,
        eventType: input.eventType,
        peerWaId: input.peerWaId,
        messageText: input.messageText,
      });
    },

    async touchContact(input) {
      const { data, error } = await supabase.rpc("whatsapp_touch_contact", {
        p_wa_id: input.waId,
        p_phone_e164: input.phoneE164,
        p_phone_key: input.phoneKey,
        p_profile_name: input.profileName,
        p_inbound_at: input.inboundAt,
      });
      if (error) throw new Error(`No se pudo registrar el contacto: ${error.message}`);
      const row = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | undefined;
      if (!row) throw new Error("No se pudo registrar el contacto");
      return contactFromRow(row);
    },

    async loadConversation(contactId) {
      const read = () =>
        supabase
          .from("whatsapp_conversations")
          .select(CONVERSATION_COLUMNS)
          .eq("contact_id", contactId)
          .maybeSingle();
      const first = await read();
      if (first.error) throw new Error(first.error.message);
      if (first.data) return conversationFromRow(first.data as Record<string, unknown>);

      const created = await supabase
        .from("whatsapp_conversations")
        .upsert({ contact_id: contactId }, { onConflict: "contact_id", ignoreDuplicates: true });
      if (created.error) throw new Error(created.error.message);
      const second = await read();
      if (second.error || !second.data) {
        throw new Error(second.error?.message ?? "No se pudo crear la conversación");
      }
      return conversationFromRow(second.data as Record<string, unknown>);
    },

    async saveConversation(current, next) {
      const { data, error } = await supabase
        .from("whatsapp_conversations")
        .update({
          ...conversationToRow(next),
          version: current.version + 1,
          updated_at: new Date().toISOString(),
        })
        .eq("id", current.id)
        .eq("version", current.version)
        .select("id");
      if (error) throw new Error(error.message);
      return Array.isArray(data) && data.length === 1;
    },

    async updateContactPreferences(contactId, patch) {
      const row: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (patch.lastClubId !== undefined) row.last_club_id = patch.lastClubId;
      if (patch.lastCity !== undefined) row.last_city = patch.lastCity;
      if (patch.lastProvince !== undefined) row.last_province = patch.lastProvince;
      const { error } = await supabase.from("whatsapp_contacts").update(row).eq("id", contactId);
      if (error) throw new Error(error.message);
    },

    async savePlayerLink(contactId, link) {
      if (link.playerId == null) {
        const { error } = await supabase
          .from("whatsapp_contact_players")
          .delete()
          .eq("contact_id", contactId)
          .eq("club_id", link.clubId);
        if (error) throw new Error(error.message);
        return;
      }
      const { error } = await supabase.from("whatsapp_contact_players").upsert(
        {
          contact_id: contactId,
          club_id: link.clubId,
          player_id: link.playerId,
          match_method: "phone",
          updated_at: new Date().toISOString(),
        },
        { onConflict: "contact_id,club_id" }
      );
      if (error) throw new Error(error.message);
    },

    completeInbound(eventId, patch) {
      return updateWhatsAppEvent(supabase, eventId, {
        processingStatus: patch.processingStatus,
        resultCode: patch.resultCode,
        errorMessage: patch.errorMessage ?? null,
        contactId: patch.contactId,
      });
    },

    async logOutbound(input) {
      await insertWhatsAppEvent(supabase, {
        clubId: null,
        phoneNumberId: input.phoneNumberId,
        waMessageId: input.waMessageId,
        direction: "outbound",
        eventType: input.eventType,
        peerWaId: input.peerWaId,
        processingStatus: input.ok ? "processed" : "failed",
        resultCode: input.resultCode,
        errorMessage: input.errorMessage,
        contactId: input.contactId,
        messageText: input.messageText,
      });
    },
  };
}
