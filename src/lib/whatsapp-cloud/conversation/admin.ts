import type { SupabaseClient } from "@supabase/supabase-js";
import { serviceWindowStatus } from "@/lib/whatsapp-cloud/conversation/service-window";

/** Vista para administradores de la plataforma. Nunca la ven los complejos. */

export type ConversationSummary = {
  contactId: number;
  waId: string;
  phone: string | null;
  profileName: string | null;
  state: string;
  activeClub: { id: number; name: string } | null;
  activePlayer: { id: number; name: string } | null;
  lastClub: { id: number; name: string } | null;
  lastInteractionAt: string;
  lastInboundAt: string | null;
  contextExpiresAt: string | null;
  serviceWindow: { open: boolean; closesAt: string | null };
};

export type ConversationHistoryItem = {
  id: number;
  direction: string;
  eventType: string;
  text: string | null;
  status: string;
  resultCode: string | null;
  error: string | null;
  createdAt: string;
};

export type ConversationDetail = ConversationSummary & {
  flowData: unknown;
  playerLinks: Array<{ club: { id: number; name: string }; player: { id: number; name: string } }>;
  history: ConversationHistoryItem[];
};

function check<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return (result.data ?? []) as T;
}

async function namesById(
  service: SupabaseClient,
  table: "clubs" | "players",
  ids: number[]
): Promise<Map<number, string>> {
  const unique = Array.from(new Set(ids.filter((id) => Number.isFinite(id))));
  if (!unique.length) return new Map();
  const columns: string = table === "clubs" ? "id, name" : "id, first_name, last_name";
  const rows = check<Array<Record<string, unknown>>>(
    (await service.from(table).select(columns).in("id", unique)) as {
      data: Array<Record<string, unknown>> | null;
      error: { message: string } | null;
    }
  );
  return new Map(
    rows.map((row) => [
      Number(row.id),
      table === "clubs"
        ? String(row.name)
        : `${String(row.first_name ?? "")} ${String(row.last_name ?? "")}`.trim(),
    ])
  );
}

function ref(id: unknown, names: Map<number, string>) {
  if (id == null) return null;
  const numeric = Number(id);
  return { id: numeric, name: names.get(numeric) ?? `#${numeric}` };
}

async function summaries(
  service: SupabaseClient,
  contacts: Array<Record<string, unknown>>,
  now: Date
): Promise<{ list: ConversationSummary[]; conversations: Map<number, Record<string, unknown>> }> {
  const ids = contacts.map((row) => Number(row.id));
  const conversations = ids.length
    ? check<Array<Record<string, unknown>>>(
        await service
          .from("whatsapp_conversations")
          .select("contact_id, state, active_club_id, active_player_id, flow_data, context_expires_at")
          .in("contact_id", ids)
      )
    : [];
  const byContact = new Map(conversations.map((row) => [Number(row.contact_id), row]));
  const clubs = await namesById(service, "clubs", [
    ...conversations.map((row) => Number(row.active_club_id)),
    ...contacts.map((row) => Number(row.last_club_id)),
  ]);
  const players = await namesById(
    service,
    "players",
    conversations.map((row) => Number(row.active_player_id))
  );

  const list = contacts.map<ConversationSummary>((contact) => {
    const conversation = byContact.get(Number(contact.id));
    const lastInboundAt = (contact.last_inbound_at as string | null) ?? null;
    return {
      contactId: Number(contact.id),
      waId: String(contact.wa_id),
      phone: (contact.phone_e164 as string | null) ?? null,
      profileName: (contact.profile_name as string | null) ?? null,
      state: String(conversation?.state ?? "INITIAL"),
      activeClub: ref(conversation?.active_club_id, clubs),
      activePlayer: ref(conversation?.active_player_id, players),
      lastClub: ref(contact.last_club_id, clubs),
      lastInteractionAt: String(contact.last_interaction_at),
      lastInboundAt,
      contextExpiresAt: (conversation?.context_expires_at as string | null) ?? null,
      serviceWindow: serviceWindowStatus(lastInboundAt, now),
    };
  });
  return { list, conversations: byContact };
}

const CONTACT_COLUMNS = "id, wa_id, phone_e164, profile_name, last_club_id, last_interaction_at, last_inbound_at";

export async function listConversations(
  service: SupabaseClient,
  options: { query?: string | null; limit?: number; now?: Date } = {}
): Promise<ConversationSummary[]> {
  let request = service
    .from("whatsapp_contacts")
    .select(CONTACT_COLUMNS)
    .order("last_interaction_at", { ascending: false })
    .limit(Math.min(Math.max(options.limit ?? 50, 1), 200));

  const query = (options.query ?? "").trim();
  if (query) {
    const digits = query.replace(/\D/g, "");
    const safe = query.replace(/[%,()]/g, " ");
    request = digits.length >= 4
      ? request.ilike("wa_id", `%${digits}%`)
      : request.ilike("profile_name", `%${safe}%`);
  }

  const contacts = check<Array<Record<string, unknown>>>(await request);
  return (await summaries(service, contacts, options.now ?? new Date())).list;
}

export async function getConversationDetail(
  service: SupabaseClient,
  contactId: number,
  now: Date = new Date()
): Promise<ConversationDetail | null> {
  const contact = await service.from("whatsapp_contacts").select(CONTACT_COLUMNS).eq("id", contactId).maybeSingle();
  if (contact.error) throw new Error(contact.error.message);
  if (!contact.data) return null;

  const { list, conversations } = await summaries(service, [contact.data as Record<string, unknown>], now);
  const links = check<Array<Record<string, unknown>>>(
    await service.from("whatsapp_contact_players").select("club_id, player_id").eq("contact_id", contactId)
  );
  const clubNames = await namesById(service, "clubs", links.map((row) => Number(row.club_id)));
  const playerNames = await namesById(service, "players", links.map((row) => Number(row.player_id)));
  const events = check<Array<Record<string, unknown>>>(
    await service
      .from("whatsapp_cloud_events")
      .select("id, direction, event_type, message_text, processing_status, result_code, error_message, created_at")
      .eq("contact_id", contactId)
      .order("created_at", { ascending: false })
      .limit(100)
  );

  return {
    ...list[0],
    flowData: conversations.get(contactId)?.flow_data ?? {},
    playerLinks: links.map((row) => ({
      club: ref(row.club_id, clubNames)!,
      player: ref(row.player_id, playerNames)!,
    })),
    history: events.map((row) => ({
      id: Number(row.id),
      direction: String(row.direction),
      eventType: String(row.event_type),
      text: (row.message_text as string | null) ?? null,
      status: String(row.processing_status),
      resultCode: (row.result_code as string | null) ?? null,
      error: (row.error_message as string | null) ?? null,
      createdAt: String(row.created_at),
    })),
  };
}
