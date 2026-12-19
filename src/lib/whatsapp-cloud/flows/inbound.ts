import type { SupabaseClient } from "@supabase/supabase-js";
import { loadClubAvailabilityClub } from "@/lib/club-availability";
import {
  whatsappAccessToken,
  whatsappCentralPhoneNumberId,
} from "@/lib/whatsapp-cloud/config";
import { claimInboundMessage, insertWhatsAppEvent, updateWhatsAppEvent } from "@/lib/whatsapp-cloud/events";
import { isFlowsPocCommand } from "@/lib/whatsapp-cloud/flows/command";
import {
  isFlowsPocPhoneAllowed,
  whatsappFlowsPocClubId,
  whatsappFlowsPocEnabled,
  whatsappFlowsPocFlowId,
} from "@/lib/whatsapp-cloud/flows/config";
import { recordFlowMetric } from "@/lib/whatsapp-cloud/flows/metrics";
import { FLOW_SCREEN_SELECT_DATE, selectDateScreen } from "@/lib/whatsapp-cloud/flows/screens";
import { sendWhatsAppFlow } from "@/lib/whatsapp-cloud/flows/send-flow";
import {
  createFlowSession,
  findFlowSessionByToken,
  updateFlowSession,
} from "@/lib/whatsapp-cloud/flows/sessions";
import type { ParsedInboundMessage, ParsedStatusUpdate } from "@/lib/whatsapp-cloud/types";

export type FlowsPocHandleResult =
  | { handled: false }
  | { handled: true; duplicate: boolean; repliesSent: number; failed: boolean };

function nfmToken(message: ParsedInboundMessage): string | null {
  const raw = message.nfmReply?.responseJson;
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { flow_token?: unknown };
    return typeof parsed.flow_token === "string" && parsed.flow_token.trim() ? parsed.flow_token.trim() : null;
  } catch {
    return null;
  }
}

export function shouldInterceptFlowsPoc(message: ParsedInboundMessage): boolean {
  if (!whatsappFlowsPocEnabled()) return false;
  const central = whatsappCentralPhoneNumberId();
  if (!central || message.phoneNumberId !== central) return false;
  if (!isFlowsPocPhoneAllowed(message.fromWaId)) return false;
  if (message.nfmReply) return true;
  return message.type === "text" && isFlowsPocCommand(message.textBody);
}

export async function handleFlowsPocMessage(
  supabase: SupabaseClient,
  message: ParsedInboundMessage,
  input: { fetchImpl?: typeof fetch; now?: Date } = {}
): Promise<FlowsPocHandleResult> {
  if (!shouldInterceptFlowsPoc(message)) return { handled: false };

  const receivedAt = Date.now();
  const claim = await claimInboundMessage(supabase, {
    clubId: null,
    phoneNumberId: message.phoneNumberId,
    waMessageId: message.waMessageId,
    eventType: message.nfmReply ? "interactive:nfm_reply" : message.type,
    peerWaId: message.fromWaId,
    messageText: message.nfmReply ? "flow_complete" : message.textBody,
  });
  if (claim.kind === "duplicate") return { handled: true, duplicate: true, repliesSent: 0, failed: false };
  if (claim.kind === "error") {
    console.error("[whatsapp-flows] claim falló", claim.message);
    return { handled: true, duplicate: false, repliesSent: 0, failed: true };
  }

  if (message.nfmReply) {
    const token = nfmToken(message);
    const session = token ? await findFlowSessionByToken(supabase, token) : null;
    if (session) {
      await updateFlowSession(supabase, session.id, {
        status: "completed",
        completedAt: new Date().toISOString(),
      });
      await recordFlowMetric(supabase, {
        sessionId: session.id,
        correlationId: session.id,
        kind: "completion",
        eventName: "nfm_reply",
        waMessageId: message.waMessageId,
      });
    } else {
      await recordFlowMetric(supabase, {
        kind: "completion",
        eventName: "nfm_reply_unmatched",
        waMessageId: message.waMessageId,
      });
    }
    await updateWhatsAppEvent(supabase, claim.eventId, {
      processingStatus: "processed",
      resultCode: "flow_complete",
    });
    return { handled: true, duplicate: false, repliesSent: 0, failed: false };
  }

  const clubId = whatsappFlowsPocClubId();
  const flowId = whatsappFlowsPocFlowId();
  const accessToken = whatsappAccessToken();
  if (!clubId || !flowId || !accessToken) {
    await updateWhatsAppEvent(supabase, claim.eventId, {
      processingStatus: "failed",
      resultCode: "flow_misconfigured",
    });
    await recordFlowMetric(supabase, { kind: "error", eventName: "flow_misconfigured" });
    return { handled: true, duplicate: false, repliesSent: 0, failed: true };
  }

  const club = await loadClubAvailabilityClub(supabase, clubId);
  if (!club) {
    await updateWhatsAppEvent(supabase, claim.eventId, {
      processingStatus: "failed",
      resultCode: "flow_club_missing",
    });
    return { handled: true, duplicate: false, repliesSent: 0, failed: true };
  }

  const created = await createFlowSession(supabase, {
    contactWaId: message.fromWaId,
    clubId,
    initialWaMessageId: message.waMessageId,
    now: input.now,
  });
  if ("error" in created) {
    await updateWhatsAppEvent(supabase, claim.eventId, {
      processingStatus: "failed",
      resultCode: created.error === "missing_tables" ? "flow_tables_missing" : "flow_session_failed",
    });
    return { handled: true, duplicate: false, repliesSent: 0, failed: true };
  }

  await recordFlowMetric(supabase, {
    sessionId: created.session.id,
    correlationId: created.session.id,
    kind: "inbound_command",
    eventName: "FLOW",
    waMessageId: message.waMessageId,
    durationMs: { receive: Date.now() - receivedAt },
  });

  const screen = selectDateScreen(club, input.now ?? new Date());
  const sendStarted = Date.now();
  const send = await sendWhatsAppFlow({
    phoneNumberId: message.phoneNumberId,
    accessToken,
    recipient: message.fromWaId,
    flowId,
    flowToken: created.token,
    buttonText: "Ver disponibilidad",
    header: club.clubName,
    body: "Consultá los horarios disponibles para jugar.",
    initialScreen: FLOW_SCREEN_SELECT_DATE,
    initialData: screen.data,
    fetchImpl: input.fetchImpl,
  });

  await insertWhatsAppEvent(supabase, {
    clubId: null,
    phoneNumberId: message.phoneNumberId,
    waMessageId: send.ok ? send.waMessageId : null,
    direction: "outbound",
    eventType: "interactive:flow",
    peerWaId: message.fromWaId,
    processingStatus: send.ok ? "processed" : "failed",
    resultCode: send.ok ? "flow_poc" : send.code ?? "send_failed",
    errorMessage: send.ok ? null : send.error,
    messageText: "flow_poc",
  });

  if (send.ok) {
    await updateFlowSession(supabase, created.session.id, { outboundWaMessageId: send.waMessageId });
  } else {
    await updateFlowSession(supabase, created.session.id, { status: "failed" });
  }

  await recordFlowMetric(supabase, {
    sessionId: created.session.id,
    correlationId: created.session.id,
    kind: "outbound_flow",
    eventName: send.ok ? "sent" : "send_failed",
    waMessageId: send.ok ? send.waMessageId : null,
    durationMs: {
      command: Date.now() - receivedAt,
      graph: Date.now() - sendStarted,
    },
  });

  await updateWhatsAppEvent(supabase, claim.eventId, {
    processingStatus: send.ok ? "processed" : "failed",
    resultCode: send.ok ? "flow_poc" : send.code ?? "send_failed",
    errorMessage: send.ok ? null : send.error,
  });

  return { handled: true, duplicate: false, repliesSent: send.ok ? 1 : 0, failed: !send.ok };
}

export async function recordFlowsPocStatus(
  supabase: SupabaseClient,
  status: ParsedStatusUpdate
): Promise<void> {
  if (!whatsappFlowsPocEnabled()) return;
  const { findFlowSessionByOutboundMessage } = await import("@/lib/whatsapp-cloud/flows/sessions");
  const session = await findFlowSessionByOutboundMessage(supabase, status.waMessageId);
  if (!session) return;
  await recordFlowMetric(supabase, {
    sessionId: session.id,
    correlationId: session.id,
    kind: status.pricing ? "pricing" : "status",
    eventName: status.status,
    waMessageId: status.waMessageId,
    billable: status.pricing?.billable ?? null,
    pricingCategory: status.pricing?.category ?? null,
    pricingType: status.pricing?.type ?? null,
    detail: status.pricing
      ? {
          pricing_model: status.pricing.pricingModel,
          billable: status.pricing.billable,
          category: status.pricing.category,
          type: status.pricing.type,
        }
      : null,
  });
}
