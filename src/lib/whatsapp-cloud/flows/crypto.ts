import {
  constants,
  createCipheriv,
  createDecipheriv,
  createPrivateKey,
  privateDecrypt,
  type KeyObject,
} from "node:crypto";

export class FlowCryptoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FlowCryptoError";
  }
}

export type EncryptedFlowRequest = {
  encrypted_flow_data: string;
  encrypted_aes_key: string;
  initial_vector: string;
};

export type DecryptedFlowRequest = {
  body: Record<string, unknown>;
  aesKey: Buffer;
  iv: Buffer;
};

function privateKeyOf(pem: string, passphrase: string): KeyObject {
  try {
    return createPrivateKey(passphrase ? { key: pem, passphrase } : pem);
  } catch {
    throw new FlowCryptoError("No se pudo leer la clave privada del Flow");
  }
}

function asEncrypted(value: unknown): EncryptedFlowRequest | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (
    typeof row.encrypted_flow_data !== "string" ||
    typeof row.encrypted_aes_key !== "string" ||
    typeof row.initial_vector !== "string"
  ) {
    return null;
  }
  return {
    encrypted_flow_data: row.encrypted_flow_data,
    encrypted_aes_key: row.encrypted_aes_key,
    initial_vector: row.initial_vector,
  };
}

/** Descifrado oficial: RSA-OAEP SHA-256 + AES-128-GCM, tag al final. */
export function decryptFlowRequest(
  payload: unknown,
  privatePem: string,
  passphrase = ""
): DecryptedFlowRequest {
  const encrypted = asEncrypted(payload);
  if (!encrypted) throw new FlowCryptoError("Payload cifrado incompleto");

  let aesKey: Buffer;
  try {
    aesKey = privateDecrypt(
      {
        key: privateKeyOf(privatePem, passphrase),
        padding: constants.RSA_PKCS1_OAEP_PADDING,
        oaepHash: "sha256",
      },
      Buffer.from(encrypted.encrypted_aes_key, "base64")
    );
  } catch {
    throw new FlowCryptoError("No se pudo descifrar la clave AES");
  }

  try {
    const flowData = Buffer.from(encrypted.encrypted_flow_data, "base64");
    const iv = Buffer.from(encrypted.initial_vector, "base64");
    const tag = flowData.subarray(-16);
    const body = flowData.subarray(0, -16);
    const decipher = createDecipheriv("aes-128-gcm", aesKey, iv);
    decipher.setAuthTag(tag);
    const json = Buffer.concat([decipher.update(body), decipher.final()]).toString("utf8");
    const parsed = JSON.parse(json) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new FlowCryptoError("Payload descifrado inválido");
    }
    return { body: parsed as Record<string, unknown>, aesKey, iv };
  } catch (error) {
    if (error instanceof FlowCryptoError) throw error;
    throw new FlowCryptoError("No se pudo descifrar el payload del Flow");
  }
}

/** La respuesta usa el IV invertido (XOR 0xFF) y se devuelve en Base64. */
export function encryptFlowResponse(response: unknown, aesKey: Buffer, iv: Buffer): string {
  const flipped = Buffer.from(iv.map((byte) => byte ^ 0xff));
  const cipher = createCipheriv("aes-128-gcm", aesKey, flipped);
  return Buffer.concat([
    cipher.update(JSON.stringify(response), "utf8"),
    cipher.final(),
    cipher.getAuthTag(),
  ]).toString("base64");
}

export function decryptFlowResponse(encoded: string, aesKey: Buffer, iv: Buffer): unknown {
  const flipped = Buffer.from(iv.map((byte) => byte ^ 0xff));
  const buffer = Buffer.from(encoded, "base64");
  const decipher = createDecipheriv("aes-128-gcm", aesKey, flipped);
  decipher.setAuthTag(buffer.subarray(-16));
  const json = Buffer.concat([decipher.update(buffer.subarray(0, -16)), decipher.final()]).toString("utf8");
  return JSON.parse(json) as unknown;
}
