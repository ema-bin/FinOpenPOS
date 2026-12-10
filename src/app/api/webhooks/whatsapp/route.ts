export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
import { whatsappAppSecret, whatsappWebhookVerifyToken } from "@/lib/whatsapp-cloud/config";
import { parseWhatsAppWebhookPayload } from "@/lib/whatsapp-cloud/parse-webhook";
import { processWhatsAppWebhookPayload } from "@/lib/whatsapp-cloud/process-inbound";
import { verifyWhatsAppSignature } from "@/lib/whatsapp-cloud/signature";

/**
 * Webhook centralizado de WhatsApp Cloud API (Meta).
 * Público: autenticidad por firma HMAC (POST) o verify token (GET).
 * No usa sesión de usuario de PadelCentral.
 */

export async function GET(request: Request) {
  const url = new URL(request.url);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge");
  const expected = whatsappWebhookVerifyToken();

  if (mode === "subscribe" && expected && token === expected && challenge) {
    return new NextResponse(challenge, {
      status: 200,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  return new NextResponse("Forbidden", { status: 403 });
}

export async function POST(request: Request) {
  const appSecret = whatsappAppSecret();
  if (!appSecret) {
    console.error("[whatsapp-cloud] falta WHATSAPP_APP_SECRET");
    return NextResponse.json({ error: "Misconfigured" }, { status: 500 });
  }

  const rawBody = await request.text();
  const signature = request.headers.get("x-hub-signature-256");
  if (!verifyWhatsAppSignature(rawBody, signature, appSecret)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 403 });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody) as unknown;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = parseWhatsAppWebhookPayload(payload);

  // Etapa 1: procesamiento durable en la misma invocación (eco de prueba es liviano).
  // Meta exige 200 rápido; con el claim idempotente los reintentos no duplican respuestas.
  try {
    const supabase = createServiceClient();
    await processWhatsAppWebhookPayload(supabase, parsed);
  } catch (error) {
    console.error("[whatsapp-cloud] error procesando webhook", error);
    // 200 para no provocar reintentos agresivos si el payload ya se validó;
    // el claim durable evita doble respuesta si Meta reintenta.
  }

  return NextResponse.json({ ok: true }, { status: 200 });
}
