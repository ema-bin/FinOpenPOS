import { constants, generateKeyPairSync, publicEncrypt, randomBytes, createCipheriv } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  decryptFlowRequest,
  decryptFlowResponse,
  encryptFlowResponse,
} from "@/lib/whatsapp-cloud/flows/crypto";
import { signFlowTokenForTest, verifyFlowTokenSignature } from "@/lib/whatsapp-cloud/flows/token-signature";

function encryptAsMeta(publicKey: string, payload: unknown) {
  const aesKey = randomBytes(16);
  const iv = randomBytes(16);
  const cipher = createCipheriv("aes-128-gcm", aesKey, iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(payload), "utf8"), cipher.final(), cipher.getAuthTag()]);
  const encryptedKey = publicEncrypt(
    { key: publicKey, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" },
    aesKey
  );
  return {
    request: {
      encrypted_flow_data: encrypted.toString("base64"),
      encrypted_aes_key: encryptedKey.toString("base64"),
      initial_vector: iv.toString("base64"),
    },
    aesKey,
    iv,
  };
}

describe("cifrado de WhatsApp Flows", () => {
  const keys = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });

  it("descifra un pedido y cifra la respuesta", () => {
    const encrypted = encryptAsMeta(keys.publicKey, { action: "ping", version: "3.0" });
    const decrypted = decryptFlowRequest(encrypted.request, keys.privateKey);
    expect(decrypted.body.action).toBe("ping");
    const response = encryptFlowResponse({ data: { status: "active" } }, decrypted.aesKey, decrypted.iv);
    expect(decryptFlowResponse(response, decrypted.aesKey, decrypted.iv)).toEqual({ data: { status: "active" } });
  });

  it("falla si el payload no se puede descifrar", () => {
    expect(() => decryptFlowRequest({ encrypted_flow_data: "aa", encrypted_aes_key: "bb", initial_vector: "cc" }, keys.privateKey))
      .toThrow();
  });

  it("verifica flow_token_signature", () => {
    const jwt = signFlowTokenForTest("token-1", "app-secret");
    expect(verifyFlowTokenSignature(jwt, "token-1", "app-secret")).toBe(true);
    expect(verifyFlowTokenSignature(jwt, "otro", "app-secret")).toBe(false);
    expect(verifyFlowTokenSignature(null, "token-1", "app-secret")).toBe(true);
  });
});
