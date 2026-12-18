import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { processWhatsAppWebhookPayload } from "@/lib/whatsapp-cloud/process-inbound";
import { WHATSAPP_TEST_TOKEN_REF } from "@/lib/whatsapp-cloud/config";
import type { ClubWhatsAppAccount } from "@/lib/whatsapp-cloud/types";
import type { ParsedInboundMessage } from "@/lib/whatsapp-cloud/types";
import { FakeDirectory, FakeStore } from "./conversation/fakes";

function message(patch: Partial<ParsedInboundMessage> = {}): ParsedInboundMessage {
  return {
    phoneNumberId: "1521276641064474",
    displayPhoneNumber: "15556374804",
    waMessageId: "wamid.1",
    fromWaId: "549111",
    type: "text",
    textBody: "Hola",
    timestamp: "1",
    contactName: "Usuario",
    ...patch,
  };
}

function account(patch: Partial<ClubWhatsAppAccount> = {}): ClubWhatsAppAccount {
  return {
    id: 1,
    club_id: 10,
    phone_number_id: "1521276641064474",
    waba_id: "waba",
    display_phone_number: "15556374804",
    access_token_ref: WHATSAPP_TEST_TOKEN_REF,
    status: "enabled",
    is_test_mode: true,
    ...patch,
  };
}

type QueryResult = { data: unknown; error: { code?: string; message?: string } | null };

function createSupabaseMock(opts: {
  account: ClubWhatsAppAccount | null;
  /** Si true, todo claim inbound falla como duplicado. */
  forceDuplicateClaim?: boolean;
  claimedIds?: Set<string>;
}) {
  const inserts: Array<Record<string, unknown>> = [];
  const updates: Array<{ id: number; patch: Record<string, unknown> }> = [];
  const claimed = opts.claimedIds ?? new Set<string>();
  let nextId = 1;

  const supabase = {
    from(table: string) {
      if (table === "club_whatsapp_accounts") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: opts.account, error: null }),
            }),
          }),
        };
      }
      if (table === "whatsapp_cloud_events") {
        return {
          insert(row: Record<string, unknown>) {
            inserts.push(row);
            const isClaim = row.direction === "inbound" && row.processing_status === "accepted";
            return {
              select: () => ({
                maybeSingle: async () => {
                  if (isClaim) {
                    const key = String(row.wa_message_id ?? "");
                    if (opts.forceDuplicateClaim || claimed.has(key)) {
                      return { data: null, error: { code: "23505", message: "duplicate" } } satisfies QueryResult;
                    }
                    claimed.add(key);
                    const id = nextId;
                    nextId += 1;
                    return { data: { id }, error: null };
                  }
                  const id = nextId;
                  nextId += 1;
                  return { data: { id }, error: null };
                },
              }),
            };
          },
          update(patch: Record<string, unknown>) {
            return {
              eq: async (_col: string, id: number) => {
                updates.push({ id, patch });
                return { error: null };
              },
            };
          },
        };
      }
      throw new Error(`tabla inesperada ${table}`);
    },
  };

  return { supabase, inserts, updates, claimed };
}

describe("processWhatsAppWebhookPayload", () => {
  beforeEach(() => {
    vi.stubEnv("WHATSAPP_TEST_ACCESS_TOKEN", "test-token");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("identifica el club, responde en modo test y registra outbound", async () => {
    const { supabase, inserts } = createSupabaseMock({ account: account() });
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ messages: [{ id: "wamid.out" }] }),
    });

    const result = await processWhatsAppWebhookPayload(supabase as never, {
      messages: [message()],
      statuses: [],
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    expect(result.repliesSent).toBe(1);
    expect(fetchImpl).toHaveBeenCalled();
    expect(inserts.some((row) => row.direction === "outbound")).toBe(true);
  });

  it("no responde si el phone_number_id es desconocido", async () => {
    const { supabase } = createSupabaseMock({ account: null });
    const fetchImpl = vi.fn();
    const result = await processWhatsAppWebhookPayload(supabase as never, {
      messages: [message()],
      statuses: [],
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(result.skipped).toBe(1);
    expect(result.repliesSent).toBe(0);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("no responde si la integración está deshabilitada", async () => {
    const { supabase } = createSupabaseMock({ account: account({ status: "disabled" }) });
    const fetchImpl = vi.fn();
    const result = await processWhatsAppWebhookPayload(supabase as never, {
      messages: [message()],
      statuses: [],
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(result.skipped).toBe(1);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("idempotencia: mensaje duplicado no vuelve a responder", async () => {
    const { supabase } = createSupabaseMock({
      account: account(),
      forceDuplicateClaim: true,
    });
    const fetchImpl = vi.fn();
    const result = await processWhatsAppWebhookPayload(supabase as never, {
      messages: [message()],
      statuses: [],
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(result.duplicates).toBe(1);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("procesamiento concurrente del mismo wa_message_id: solo uno responde", async () => {
    const claimedIds = new Set<string>();
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ messages: [{ id: "wamid.out" }] }),
    });
    const run = () => {
      const { supabase } = createSupabaseMock({ account: account(), claimedIds });
      return processWhatsAppWebhookPayload(supabase as never, {
        messages: [message({ waMessageId: "wamid.same" })],
        statuses: [],
        fetchImpl: fetchImpl as unknown as typeof fetch,
      });
    };
    const [a, b] = await Promise.all([run(), run()]);
    expect(a.repliesSent + b.repliesSent).toBe(1);
    expect(a.duplicates + b.duplicates).toBe(1);
  });

  it("statuses no generan respuestas", async () => {
    const { supabase, inserts } = createSupabaseMock({ account: account() });
    const fetchImpl = vi.fn();
    const result = await processWhatsAppWebhookPayload(supabase as never, {
      messages: [],
      statuses: [
        {
          phoneNumberId: "1521276641064474",
          waMessageId: "wamid.out",
          status: "read",
          recipientId: "549111",
          timestamp: "1",
        },
      ],
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(result.statusesHandled).toBe(1);
    expect(result.repliesSent).toBe(0);
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(inserts[0].direction).toBe("status");
  });

  it("procesa varios mensajes en una solicitud", async () => {
    const { supabase } = createSupabaseMock({ account: account() });
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ messages: [{ id: "wamid.out" }] }),
    });

    const result = await processWhatsAppWebhookPayload(supabase as never, {
      messages: [
        message({ waMessageId: "wamid.a" }),
        message({ waMessageId: "wamid.b", textBody: "Chau" }),
      ],
      statuses: [],
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    expect(result.messagesHandled).toBe(2);
    expect(result.repliesSent).toBe(2);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  describe("número central conversacional", () => {
    const CENTRAL = "1482367998298940";

    function conversations() {
      const store = new FakeStore();
      const sendReply = vi.fn(async () => ({ ok: true as const, waMessageId: "wamid.bot", httpStatus: 200 }));
      return {
        store,
        sendReply,
        overrides: {
          store,
          directory: new FakeDirectory([{ id: 1, name: "Padel Center Puan", city: "Puan", province: "Buenos Aires" }]),
          sendReply,
          accessToken: "token-de-prueba",
        },
      };
    }

    function centralMessage(patch: Partial<ParsedInboundMessage> = {}) {
      return message({ phoneNumberId: CENTRAL, fromWaId: "5492914140370", ...patch });
    }

    beforeEach(() => {
      vi.stubEnv("WHATSAPP_CENTRAL_PHONE_NUMBER_ID", CENTRAL);
    });

    it("modo off: sigue el comportamiento anterior", async () => {
      vi.stubEnv("WHATSAPP_CONVERSATIONS_MODE", "off");
      const { supabase } = createSupabaseMock({ account: null });
      const bot = conversations();
      const result = await processWhatsAppWebhookPayload(supabase as never, {
        messages: [centralMessage()],
        statuses: [],
        conversations: bot.overrides,
      });
      expect(result.skipped).toBe(1);
      expect(bot.sendReply).not.toHaveBeenCalled();
      expect(bot.store.events).toHaveLength(0);
    });

    it("modo allowlist: solo responde a los números habilitados (en cualquier formato)", async () => {
      vi.stubEnv("WHATSAPP_CONVERSATIONS_MODE", "allowlist");
      vi.stubEnv("WHATSAPP_CONVERSATIONS_ALLOWLIST", "0291 15-414-0370");
      const { supabase } = createSupabaseMock({ account: null });
      const bot = conversations();
      const result = await processWhatsAppWebhookPayload(supabase as never, {
        messages: [centralMessage(), centralMessage({ waMessageId: "wamid.2", fromWaId: "5491122223333" })],
        statuses: [],
        conversations: bot.overrides,
      });
      expect(result.repliesSent).toBe(1);
      expect(result.skipped).toBe(1);
      expect(bot.sendReply).toHaveBeenCalledTimes(1);
      expect(bot.store.contact("5492914140370")).not.toBeNull();
      expect(bot.store.contact("5491122223333")).toBeNull();
    });

    it("modo on: otro phone_number_id no entra al bot", async () => {
      vi.stubEnv("WHATSAPP_CONVERSATIONS_MODE", "on");
      const { supabase } = createSupabaseMock({ account: null });
      const bot = conversations();
      await processWhatsAppWebhookPayload(supabase as never, {
        messages: [centralMessage({ phoneNumberId: "otro" })],
        statuses: [],
        conversations: bot.overrides,
      });
      expect(bot.sendReply).not.toHaveBeenCalled();
    });

    it("modo on: los statuses nunca se procesan como mensajes", async () => {
      vi.stubEnv("WHATSAPP_CONVERSATIONS_MODE", "on");
      const { supabase, inserts } = createSupabaseMock({ account: null });
      const bot = conversations();
      const result = await processWhatsAppWebhookPayload(supabase as never, {
        messages: [],
        statuses: [
          { phoneNumberId: CENTRAL, waMessageId: "wamid.bot", status: "delivered", recipientId: "5492914140370", timestamp: "1" },
        ],
        conversations: bot.overrides,
      });
      expect(result).toMatchObject({ statusesHandled: 1, messagesHandled: 0, repliesSent: 0 });
      expect(bot.sendReply).not.toHaveBeenCalled();
      expect(bot.store.contacts.size).toBe(0);
      expect(inserts[0].direction).toBe("status");
    });
  });

  it("no usa credenciales de prueba fuera de is_test_mode", async () => {
    const { supabase } = createSupabaseMock({
      account: account({ is_test_mode: false, status: "enabled" }),
    });
    const fetchImpl = vi.fn();
    const result = await processWhatsAppWebhookPayload(supabase as never, {
      messages: [message()],
      statuses: [],
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(result.repliesSent).toBe(0);
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
