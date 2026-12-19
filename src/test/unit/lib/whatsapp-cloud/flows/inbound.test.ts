import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { processWhatsAppWebhookPayload } from "@/lib/whatsapp-cloud/process-inbound";
import type { ParsedInboundMessage } from "@/lib/whatsapp-cloud/types";
import { FakeDirectory, FakeStore } from "../conversation/fakes";

vi.mock("@/lib/club-availability", () => ({
  loadClubAvailabilityClub: vi.fn(async () => ({
    clubId: 7,
    clubName: "Padel Center Puan",
    timeZone: "America/Argentina/Buenos_Aires",
    openTime: "10:00",
    closeTime: "01:00",
    overnight: true,
    occupancyStart: "13:00",
    occupancyEnd: "23:30",
    contact: null,
    courts: [{ id: 1, name: "Cancha 1" }],
    closedDates: [],
  })),
}));

function message(patch: Partial<ParsedInboundMessage> = {}): ParsedInboundMessage {
  return {
    phoneNumberId: "1482367998298940",
    displayPhoneNumber: "54911",
    waMessageId: "wamid.flow",
    fromWaId: "5492914140370",
    type: "text",
    textBody: "FLOW",
    timestamp: "1",
    contactName: "Usuario",
    ...patch,
  };
}

function createSupabaseMock() {
  const inserts: Array<Record<string, unknown>> = [];
  const claimed = new Set<string>();
  const supabase = {
    from(table: string) {
      if (table === "whatsapp_cloud_events") {
        return {
          insert(row: Record<string, unknown>) {
            inserts.push(row);
            return {
              select() {
                return {
                  maybeSingle: async () => {
                    const id = String(row.wa_message_id ?? "");
                    if (id && claimed.has(id)) return { data: null, error: { code: "23505" } };
                    if (id) claimed.add(id);
                    return { data: { id: inserts.length }, error: null };
                  },
                };
              },
            };
          },
          update() {
            return { eq: async () => ({ error: null }) };
          },
        };
      }
      if (table === "whatsapp_flow_sessions") {
        return {
          insert() {
            return {
              select() {
                return {
                  maybeSingle: async () => ({
                    data: {
                      id: "sess-1",
                      token_hash: "hash",
                      contact_wa_id: "5492914140370",
                      club_id: 7,
                      flow_name: "pcp_availability_poc",
                      status: "open",
                      initial_wa_message_id: "wamid.flow",
                      outbound_wa_message_id: null,
                      last_date: null,
                      created_at: "2026-12-19T12:00:00.000Z",
                      expires_at: "2026-12-19T13:00:00.000Z",
                    },
                    error: null,
                  }),
                };
              },
            };
          },
          update() {
            return { eq: async () => ({ error: null }) };
          },
          select() {
            return {
              eq() {
                return { maybeSingle: async () => ({ data: null, error: null }) };
              },
            };
          },
        };
      }
      if (table === "whatsapp_flow_metrics") {
        return { insert: async () => ({ error: null }) };
      }
      throw new Error(`tabla inesperada ${table}`);
    },
  };
  return { supabase, inserts };
}

describe("activación de la prueba Flows", () => {
  const store = new FakeStore();
  const sendReply = vi.fn(async () => ({ ok: true as const, waMessageId: "wamid.bot", httpStatus: 200 }));

  beforeEach(() => {
    vi.stubEnv("WHATSAPP_CENTRAL_PHONE_NUMBER_ID", "1482367998298940");
    vi.stubEnv("WHATSAPP_CONVERSATIONS_MODE", "on");
    vi.stubEnv("WHATSAPP_ACCESS_TOKEN", "token");
    vi.stubEnv("WHATSAPP_FLOWS_POC_CLUB_ID", "7");
    vi.stubEnv("WHATSAPP_FLOWS_POC_FLOW_ID", "flow-1");
    sendReply.mockClear();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  function conversations() {
    return {
      store,
      directory: new FakeDirectory([{ id: 1, name: "Padel Center Puan", city: "Puan", province: "Buenos Aires" }]),
      sendReply,
      accessToken: "token",
    };
  }

  it("con el flag apagado, FLOW sigue el bot actual", async () => {
    vi.stubEnv("WHATSAPP_FLOWS_POC_ENABLED", "false");
    vi.stubEnv("WHATSAPP_FLOWS_POC_ALLOWED_PHONES", "5492914140370");
    const { supabase } = createSupabaseMock();
    const fetchImpl = vi.fn();
    await processWhatsAppWebhookPayload(supabase as never, {
      messages: [message()],
      statuses: [],
      fetchImpl: fetchImpl as unknown as typeof fetch,
      conversations: conversations(),
    });
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(sendReply).toHaveBeenCalled();
  });

  it("un número no autorizado o una allowlist vacía no interceptan FLOW", async () => {
    vi.stubEnv("WHATSAPP_FLOWS_POC_ENABLED", "true");
    vi.stubEnv("WHATSAPP_FLOWS_POC_ALLOWED_PHONES", "");
    const { supabase } = createSupabaseMock();
    await processWhatsAppWebhookPayload(supabase as never, {
      messages: [message({ waMessageId: "wamid.unauth" })],
      statuses: [],
      conversations: conversations(),
    });
    expect(sendReply).toHaveBeenCalled();
  });

  it("envía un solo mensaje Flow y no llama al bot", async () => {
    vi.stubEnv("WHATSAPP_FLOWS_POC_ENABLED", "true");
    vi.stubEnv("WHATSAPP_FLOWS_POC_ALLOWED_PHONES", "5492914140370");
    const { supabase } = createSupabaseMock();
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ messages: [{ id: "wamid.out" }] }),
    });
    const result = await processWhatsAppWebhookPayload(supabase as never, {
      messages: [message({ waMessageId: "wamid.probar", textBody: "Probar flow" })],
      statuses: [],
      fetchImpl: fetchImpl as unknown as typeof fetch,
      conversations: conversations(),
    });
    expect(result.repliesSent).toBe(1);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(sendReply).not.toHaveBeenCalled();
    const body = JSON.parse(String(fetchImpl.mock.calls[0][1].body));
    expect(body.interactive.type).toBe("flow");
    expect(body.interactive.action.parameters.flow_cta).toBe("Ver disponibilidad");
  });

  it("un FLOW duplicado no reenvía", async () => {
    vi.stubEnv("WHATSAPP_FLOWS_POC_ENABLED", "true");
    vi.stubEnv("WHATSAPP_FLOWS_POC_ALLOWED_PHONES", "5492914140370");
    const { supabase } = createSupabaseMock();
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ messages: [{ id: "wamid.out" }] }),
    });
    await processWhatsAppWebhookPayload(supabase as never, {
      messages: [message({ waMessageId: "wamid.dup" }), message({ waMessageId: "wamid.dup" })],
      statuses: [],
      fetchImpl: fetchImpl as unknown as typeof fetch,
      conversations: conversations(),
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("nfm_reply no dispara el bot ni un mensaje extra", async () => {
    vi.stubEnv("WHATSAPP_FLOWS_POC_ENABLED", "true");
    vi.stubEnv("WHATSAPP_FLOWS_POC_ALLOWED_PHONES", "5492914140370");
    const { supabase } = createSupabaseMock();
    const fetchImpl = vi.fn();
    const result = await processWhatsAppWebhookPayload(supabase as never, {
      messages: [message({
        waMessageId: "wamid.nfm",
        type: "interactive",
        textBody: "Sent",
        nfmReply: { name: "flow", body: "Sent", responseJson: "{\"flow_token\":\"abc\"}" },
      })],
      statuses: [],
      fetchImpl: fetchImpl as unknown as typeof fetch,
      conversations: conversations(),
    });
    expect(result.repliesSent).toBe(0);
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(sendReply).not.toHaveBeenCalled();
  });
});
