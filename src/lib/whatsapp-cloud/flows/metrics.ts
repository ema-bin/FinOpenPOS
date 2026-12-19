import type { SupabaseClient } from "@supabase/supabase-js";

export type FlowMetricKind =
  | "inbound_command"
  | "outbound_flow"
  | "status"
  | "pricing"
  | "data_exchange"
  | "availability"
  | "navigation"
  | "completion"
  | "error";

export async function recordFlowMetric(
  supabase: SupabaseClient,
  input: {
    sessionId?: string | null;
    correlationId?: string | null;
    kind: FlowMetricKind;
    eventName: string;
    waMessageId?: string | null;
    dateQueried?: string | null;
    slotsReturned?: number | null;
    billable?: boolean | null;
    pricingCategory?: string | null;
    pricingType?: string | null;
    durationMs?: Record<string, number> | null;
    detail?: Record<string, unknown> | null;
  }
): Promise<void> {
  const { error } = await supabase.from("whatsapp_flow_metrics").insert({
    session_id: input.sessionId ?? null,
    correlation_id: input.correlationId ?? input.sessionId ?? null,
    kind: input.kind,
    event_name: input.eventName,
    wa_message_id: input.waMessageId ?? null,
    date_queried: input.dateQueried ?? null,
    slots_returned: input.slotsReturned ?? null,
    billable: input.billable ?? null,
    pricing_category: input.pricingCategory ?? null,
    pricing_type: input.pricingType ?? null,
    duration_ms: input.durationMs ?? null,
    detail: input.detail ?? null,
  });
  if (error) {
    console.error("[whatsapp-flows] no se pudo registrar la métrica", {
      kind: input.kind,
      eventName: input.eventName,
      code: error.code,
    });
  }
}
