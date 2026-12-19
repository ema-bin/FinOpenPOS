import type { SupabaseClient } from "@supabase/supabase-js";
import { whatsappAppSecret } from "@/lib/whatsapp-cloud/config";
import { verifyWhatsAppSignature } from "@/lib/whatsapp-cloud/signature";
import {
  whatsappFlowsPrivateKey,
  whatsappFlowsPrivateKeyPassphrase,
} from "@/lib/whatsapp-cloud/flows/config";
import {
  decryptFlowRequest,
  encryptFlowResponse,
  FlowCryptoError,
} from "@/lib/whatsapp-cloud/flows/crypto";
import { handleFlowAction, type FlowHandlerDeps } from "@/lib/whatsapp-cloud/flows/handler";
import { recordFlowMetric } from "@/lib/whatsapp-cloud/flows/metrics";

export type FlowEndpointResult = {
  status: number;
  body: string;
  contentType: string;
};

function jsonResult(status: number, body: unknown): FlowEndpointResult {
  return { status, body: JSON.stringify(body), contentType: "application/json" };
}

export async function processFlowEndpointRequest(
  supabase: SupabaseClient,
  input: {
    rawBody: string;
    signature: string | null;
    deps?: FlowHandlerDeps;
  }
): Promise<FlowEndpointResult> {
  const started = Date.now();
  const appSecret = whatsappAppSecret();
  if (!appSecret) return jsonResult(500, { error: "Misconfigured" });

  const validateStarted = Date.now();
  if (!verifyWhatsAppSignature(input.rawBody, input.signature, appSecret)) {
    return jsonResult(403, { error: "Invalid signature" });
  }
  const validateMs = Date.now() - validateStarted;

  let encrypted: unknown;
  try {
    encrypted = JSON.parse(input.rawBody) as unknown;
  } catch {
    return jsonResult(400, { error: "Invalid JSON" });
  }

  const privateKey = whatsappFlowsPrivateKey();
  if (!privateKey) return jsonResult(500, { error: "Misconfigured" });

  const decryptStarted = Date.now();
  let decrypted;
  try {
    decrypted = decryptFlowRequest(encrypted, privateKey, whatsappFlowsPrivateKeyPassphrase());
  } catch (error) {
    if (error instanceof FlowCryptoError) {
      return { status: 421, body: "", contentType: "text/plain" };
    }
    return { status: 421, body: "", contentType: "text/plain" };
  }
  const decryptMs = Date.now() - decryptStarted;

  const handled = await handleFlowAction(supabase, decrypted.body, input.deps);
  if (handled.httpStatus !== 200) {
    return jsonResult(handled.httpStatus, handled.response);
  }

  const encryptStarted = Date.now();
  const encryptedResponse = encryptFlowResponse(handled.response, decrypted.aesKey, decrypted.iv);
  const encryptMs = Date.now() - encryptStarted;

  const action = typeof decrypted.body.action === "string" ? decrypted.body.action : "unknown";
  if (action !== "ping") {
    await recordFlowMetric(supabase, {
      kind: "data_exchange",
      eventName: "endpoint",
      durationMs: {
        validate: validateMs,
        decrypt: decryptMs,
        encrypt: encryptMs,
        total: Date.now() - started,
      },
      detail: { action },
    });
  }

  return { status: 200, body: encryptedResponse, contentType: "text/plain" };
}
