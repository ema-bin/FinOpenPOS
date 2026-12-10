import { afterEach, describe, expect, it, vi } from "vitest";
import { sendWhatsAppTextMessage } from "@/lib/whatsapp-cloud/send-text";

describe("sendWhatsAppTextMessage", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("envía texto con el phone_number_id correcto", async () => {
    vi.stubEnv("WHATSAPP_GRAPH_API_VERSION", "v21.0");
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ messages: [{ id: "wamid.out" }] }),
    });

    const result = await sendWhatsAppTextMessage({
      phoneNumberId: "1521276641064474",
      accessToken: "token",
      toWaId: "54911-1",
      body: "Hola",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    expect(result).toEqual({ ok: true, waMessageId: "wamid.out", httpStatus: 200 });
    expect(fetchImpl).toHaveBeenCalledWith(
      "https://graph.facebook.com/v21.0/1521276641064474/messages",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({ Authorization: "Bearer token" }),
      })
    );
    const body = JSON.parse((fetchImpl.mock.calls[0][1] as RequestInit).body as string);
    expect(body.to).toBe("549111");
  });

  it("marca token inválido", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({ error: { message: "Invalid OAuth", type: "OAuthException" } }),
    });
    const result = await sendWhatsAppTextMessage({
      phoneNumberId: "1",
      accessToken: "bad",
      toWaId: "5491",
      body: "x",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("token_invalid");
  });

  it("maneja error de red", async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new Error("offline"));
    const result = await sendWhatsAppTextMessage({
      phoneNumberId: "1",
      accessToken: "token",
      toWaId: "5491",
      body: "x",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("network");
  });
});
