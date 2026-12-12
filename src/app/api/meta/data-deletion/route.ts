export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { whatsappAppSecret } from "@/lib/whatsapp-cloud/config";
import { privacyContactEmail, publicSiteOrigin } from "@/lib/legal/privacy";

/**
 * Data Deletion Request Callback de Meta App Dashboard.
 * Meta envía POST con signed_request cuando un usuario pide borrar datos de la app.
 * Docs: https://developers.facebook.com/docs/development/create-an-app/app-dashboard/data-deletion-callback
 *
 * En esta etapa registramos el pedido y devolvemos URL + código de seguimiento.
 * La eliminación operativa de datos de WhatsApp/complejos se gestiona manualmente
 * vía el contacto de privacidad (sin Facebook Login de jugadores todavía).
 */
export async function POST(request: Request) {
  const secret = whatsappAppSecret();
  if (!secret) {
    return NextResponse.json({ error: "Misconfigured" }, { status: 500 });
  }

  const form = await request.formData().catch(() => null);
  const signedRequest = form?.get("signed_request");
  if (typeof signedRequest !== "string" || !signedRequest.includes(".")) {
    return NextResponse.json({ error: "Invalid signed_request" }, { status: 400 });
  }

  const parsed = parseSignedRequest(signedRequest, secret);
  if (!parsed) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 403 });
  }

  const userId = typeof parsed.user_id === "string" ? parsed.user_id : String(parsed.user_id ?? "");
  const confirmationCode = `pc-${Date.now().toString(36)}-${userId.slice(-6) || "user"}`;
  const origin = publicSiteOrigin(new URL(request.url).origin);
  const statusUrl = `${origin}/privacidad#eliminacion`;

  console.info("[meta-data-deletion] solicitud recibida", {
    userId: userId || null,
    confirmationCode,
    contact: privacyContactEmail(),
  });

  return NextResponse.json({
    url: statusUrl,
    confirmation_code: confirmationCode,
  });
}

function parseSignedRequest(
  signedRequest: string,
  secret: string
): Record<string, unknown> | null {
  const [encodedSig, payload] = signedRequest.split(".", 2);
  if (!encodedSig || !payload) return null;

  let sig: Buffer;
  let data: Record<string, unknown>;
  try {
    sig = Buffer.from(base64UrlDecode(encodedSig));
    data = JSON.parse(Buffer.from(base64UrlDecode(payload)).toString("utf8")) as Record<
      string,
      unknown
    >;
  } catch {
    return null;
  }

  const expected = createHmac("sha256", secret).update(payload).digest();
  if (sig.length !== expected.length || !timingSafeEqual(sig, expected)) {
    return null;
  }
  return data;
}

function base64UrlDecode(input: string): Buffer {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/");
  const pad = padded.length % 4 === 0 ? "" : "=".repeat(4 - (padded.length % 4));
  return Buffer.from(padded + pad, "base64");
}
