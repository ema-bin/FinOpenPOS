import { constants, generateKeyPairSync, publicEncrypt, randomBytes, createCipheriv } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { decryptFlowResponse } from "@/lib/whatsapp-cloud/flows/crypto";
import { processFlowEndpointRequest } from "@/lib/whatsapp-cloud/flows/endpoint";
import { signFlowTokenForTest } from "@/lib/whatsapp-cloud/flows/token-signature";
import { signWhatsAppBody } from "@/lib/whatsapp-cloud/signature";
import type { FlowSession } from "@/lib/whatsapp-cloud/flows/sessions";

const keys = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
});

function encryptAsMeta(payload: unknown) {
  const aesKey = randomBytes(16);
  const iv = randomBytes(16);
  const cipher = createCipheriv("aes-128-gcm", aesKey, iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(payload), "utf8"), cipher.final(), cipher.getAuthTag()]);
  const encryptedKey = publicEncrypt(
    { key: keys.publicKey, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" },
    aesKey
  );
  return {
    rawBody: JSON.stringify({
      encrypted_flow_data: encrypted.toString("base64"),
      encrypted_aes_key: encryptedKey.toString("base64"),
      initial_vector: iv.toString("base64"),
    }),
    aesKey,
    iv,
  };
}

const club = {
  clubId: 7,
  clubName: "Padel Center Puan",
  timeZone: "America/Argentina/Buenos_Aires",
  openTime: "10:00",
  closeTime: "01:00",
  overnight: true,
  occupancyStart: "13:00",
  occupancyEnd: "23:30",
  contact: "2923 000000",
  courts: [{ id: 1, name: "Cancha 1" }],
  closedDates: [],
};

function session(patch: Partial<FlowSession> = {}): FlowSession {
  return {
    id: "sess-1",
    tokenHash: "hash",
    contactWaId: "5492914140370",
    clubId: 7,
    flowName: "pcp_availability_poc",
    status: "open",
    initialWaMessageId: "wamid.in",
    outboundWaMessageId: "wamid.out",
    lastDate: null,
    createdAt: "2026-12-19T12:00:00.000Z",
    expiresAt: "2026-12-19T18:00:00.000Z",
    ...patch,
  };
}

describe("endpoint de WhatsApp Flows", () => {
  beforeEach(() => {
    vi.stubEnv("WHATSAPP_APP_SECRET", "app-secret");
    vi.stubEnv("WHATSAPP_FLOWS_PRIVATE_KEY", keys.privateKey);
    vi.stubEnv("WHATSAPP_FLOWS_POC_ENABLED", "true");
    vi.stubEnv("WHATSAPP_FLOWS_POC_CLUB_ID", "7");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  const supabase = { from: () => ({ insert: async () => ({ error: null }) }) };

  async function post(payload: unknown, signature?: string | null) {
    const encrypted = encryptAsMeta(payload);
    const result = await processFlowEndpointRequest(supabase as never, {
      rawBody: encrypted.rawBody,
      signature: signature === undefined ? signWhatsAppBody(encrypted.rawBody, "app-secret") : signature,
      deps: {
        now: () => new Date("2026-12-19T15:00:00.000Z"),
        clubId: 7,
        enabled: true,
        loadClub: async () => club,
        findSession: async (token) => (token === "good-token" ? session() : token === "expired" ? session({ expiresAt: "2026-12-19T12:00:00.000Z" }) : null),
        saveSession: async () => undefined,
        availability: async ({ date }) => ({
          status: date === "2026-12-27" ? "SCHEDULE_NOT_GENERATED" : "AVAILABLE",
          clubId: 7,
          clubName: "Padel Center Puan",
          date,
          timeZone: club.timeZone,
          contact: club.contact,
          slots: date === "2026-12-27" ? [] : [{ courtName: "Cancha 1", startTime: "14:00", endTime: "15:30", durationMinutes: 90 }],
        }),
        metric: async () => undefined,
      },
    });
    return { result, encrypted };
  }

  it("responde el health check cifrado", async () => {
    const { result, encrypted } = await post({ version: "3.0", action: "ping" });
    expect(result.status).toBe(200);
    expect(result.contentType).toBe("text/plain");
    expect(decryptFlowResponse(result.body, encrypted.aesKey, encrypted.iv)).toEqual({ data: { status: "active" } });
  });

  it("rechaza firma inválida y payload que no se puede descifrar", async () => {
    const { result } = await post({ action: "ping" }, "sha256=00");
    expect(result.status).toBe(403);
    const rawBody = JSON.stringify({ encrypted_flow_data: "aa", encrypted_aes_key: "bb", initial_vector: "cc" });
    const broken = await processFlowEndpointRequest(supabase as never, {
      rawBody,
      signature: signWhatsAppBody(rawBody, "app-secret"),
    });
    expect(broken.status).toBe(421);
  });

  it("consulta disponibilidad con token válido y permite otra fecha en la misma sesión", async () => {
    const first = await post({
      version: "3.0",
      action: "data_exchange",
      screen: "SELECT_DATE",
      flow_token: "good-token",
      flow_token_signature: signFlowTokenForTest("good-token", "app-secret"),
      data: { date: "2026-12-20" },
    });
    const firstBody = decryptFlowResponse(first.result.body, first.encrypted.aesKey, first.encrypted.iv) as { screen: string; data: { slots_text: string } };
    expect(firstBody.screen).toBe("RESULTS");
    expect(firstBody.data.slots_text).toContain("Cancha 1");

    const second = await post({
      version: "3.0",
      action: "data_exchange",
      screen: "SELECT_DATE",
      flow_token: "good-token",
      data: { date: "2026-12-27" },
    });
    const secondBody = decryptFlowResponse(second.result.body, second.encrypted.aesKey, second.encrypted.iv) as { data: { slots_text: string } };
    expect(secondBody.data.slots_text).toContain("Todavía no tenemos habilitada la agenda");
  });

  it("maneja token expirado, inexistente, acción desconocida y pantalla desconocida", async () => {
    const expired = await post({ action: "INIT", flow_token: "expired", version: "3.0" });
    const expiredBody = decryptFlowResponse(expired.result.body, expired.encrypted.aesKey, expired.encrypted.iv) as { data: { error_message: string } };
    expect(expiredBody.data.error_message).toMatch(/expiró/);

    const missing = await post({ action: "INIT", flow_token: "nope", version: "3.0" });
    const missingBody = decryptFlowResponse(missing.result.body, missing.encrypted.aesKey, missing.encrypted.iv) as { data: { error_message: string } };
    expect(missingBody.data.error_message).toMatch(/no es válida/);

    const unknownAction = await post({ action: "WHATEVER", screen: "SELECT_DATE", flow_token: "good-token", version: "3.0", data: {} });
    const unknownActionBody = decryptFlowResponse(unknownAction.result.body, unknownAction.encrypted.aesKey, unknownAction.encrypted.iv) as { screen: string };
    expect(unknownActionBody.screen).toBe("SELECT_DATE");

    const unknownScreen = await post({ action: "data_exchange", screen: "OTHER", flow_token: "good-token", version: "3.0", data: { date: "2026-12-20" } });
    const unknownScreenBody = decryptFlowResponse(unknownScreen.result.body, unknownScreen.encrypted.aesKey, unknownScreen.encrypted.iv) as { screen: string };
    expect(unknownScreenBody.screen).toBe("SELECT_DATE");
  });
});
