import { createHash, randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { WHATSAPP_FLOW_POC_NAME, whatsappFlowsSessionTtlMinutes } from "@/lib/whatsapp-cloud/flows/config";

export type FlowSessionStatus = "open" | "completed" | "expired" | "failed";

export type FlowSession = {
  id: string;
  tokenHash: string;
  contactWaId: string;
  clubId: number;
  flowName: string;
  status: FlowSessionStatus;
  initialWaMessageId: string | null;
  outboundWaMessageId: string | null;
  lastDate: string | null;
  createdAt: string;
  expiresAt: string;
};

export function hashFlowToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function newFlowToken(): string {
  return randomBytes(32).toString("base64url");
}

function missingRelation(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return error.code === "42P01" || error.code === "PGRST205" || /does not exist|schema cache/i.test(error.message ?? "");
}

function sessionFromRow(row: Record<string, unknown>): FlowSession {
  return {
    id: String(row.id),
    tokenHash: String(row.token_hash),
    contactWaId: String(row.contact_wa_id),
    clubId: Number(row.club_id),
    flowName: String(row.flow_name),
    status: row.status as FlowSessionStatus,
    initialWaMessageId: row.initial_wa_message_id ? String(row.initial_wa_message_id) : null,
    outboundWaMessageId: row.outbound_wa_message_id ? String(row.outbound_wa_message_id) : null,
    lastDate: row.last_date ? String(row.last_date).slice(0, 10) : null,
    createdAt: String(row.created_at),
    expiresAt: String(row.expires_at),
  };
}

export async function createFlowSession(
  supabase: SupabaseClient,
  input: {
    contactWaId: string;
    clubId: number;
    initialWaMessageId: string | null;
    now?: Date;
  }
): Promise<{ session: FlowSession; token: string } | { error: string }> {
  const token = newFlowToken();
  const now = input.now ?? new Date();
  const expires = new Date(now.getTime() + whatsappFlowsSessionTtlMinutes() * 60_000);
  const { data, error } = await supabase
    .from("whatsapp_flow_sessions")
    .insert({
      token_hash: hashFlowToken(token),
      contact_wa_id: input.contactWaId,
      club_id: input.clubId,
      flow_name: WHATSAPP_FLOW_POC_NAME,
      status: "open",
      initial_wa_message_id: input.initialWaMessageId,
      expires_at: expires.toISOString(),
    })
    .select(
      "id, token_hash, contact_wa_id, club_id, flow_name, status, initial_wa_message_id, outbound_wa_message_id, last_date, created_at, expires_at"
    )
    .maybeSingle();

  if (error || !data) {
    return { error: missingRelation(error) ? "missing_tables" : error?.message ?? "session_insert_failed" };
  }
  return { session: sessionFromRow(data as Record<string, unknown>), token };
}

export async function findFlowSessionByToken(
  supabase: SupabaseClient,
  token: string
): Promise<FlowSession | null> {
  const { data, error } = await supabase
    .from("whatsapp_flow_sessions")
    .select(
      "id, token_hash, contact_wa_id, club_id, flow_name, status, initial_wa_message_id, outbound_wa_message_id, last_date, created_at, expires_at"
    )
    .eq("token_hash", hashFlowToken(token))
    .maybeSingle();
  if (error || !data) return null;
  return sessionFromRow(data as Record<string, unknown>);
}

export async function findFlowSessionByOutboundMessage(
  supabase: SupabaseClient,
  waMessageId: string
): Promise<FlowSession | null> {
  const { data, error } = await supabase
    .from("whatsapp_flow_sessions")
    .select(
      "id, token_hash, contact_wa_id, club_id, flow_name, status, initial_wa_message_id, outbound_wa_message_id, last_date, created_at, expires_at"
    )
    .eq("outbound_wa_message_id", waMessageId)
    .maybeSingle();
  if (error || !data) return null;
  return sessionFromRow(data as Record<string, unknown>);
}

export function sessionIsOpen(session: FlowSession, now = new Date()): boolean {
  return session.status === "open" && new Date(session.expiresAt).getTime() > now.getTime();
}

export async function updateFlowSession(
  supabase: SupabaseClient,
  sessionId: string,
  patch: {
    status?: FlowSessionStatus;
    outboundWaMessageId?: string | null;
    lastDate?: string | null;
    completedAt?: string | null;
  }
): Promise<void> {
  const row: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.status) row.status = patch.status;
  if (patch.outboundWaMessageId !== undefined) row.outbound_wa_message_id = patch.outboundWaMessageId;
  if (patch.lastDate !== undefined) row.last_date = patch.lastDate;
  if (patch.completedAt !== undefined) row.completed_at = patch.completedAt;
  const { error } = await supabase.from("whatsapp_flow_sessions").update(row).eq("id", sessionId);
  if (error) {
    console.error("[whatsapp-flows] no se pudo actualizar la sesión", { sessionId, code: error.code });
  }
}
