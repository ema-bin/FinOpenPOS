export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
import { requirePlatformWhatsAppAccess } from "@/lib/whatsapp-cloud/platform-access";
import { insertWhatsAppEvent } from "@/lib/whatsapp-cloud/events";
import { sendWhatsAppTemplateMessage } from "@/lib/whatsapp-cloud/send-template";
import { sendWhatsAppTextMessage } from "@/lib/whatsapp-cloud/send-text";

type SendBody = {
  to?: string;
  mode?: "text" | "template";
  text?: string;
  templateName?: string;
  languageCode?: string;
  bodyParameters?: string[];
};

/**
 * POST: envía texto o plantilla vía Cloud API.
 * Devuelve el resultado real de Meta (no simula éxitos).
 */
export async function POST(request: Request) {
  const access = await requirePlatformWhatsAppAccess();
  if (!access.ok) return access.response;

  let body: SendBody;
  try {
    body = (await request.json()) as SendBody;
  } catch {
    return NextResponse.json({ error: "JSON inválido" }, { status: 400 });
  }

  const to = String(body.to ?? "").trim();
  if (!to) {
    return NextResponse.json({ error: "Indicá el número destinatario" }, { status: 400 });
  }

  const mode = body.mode === "template" ? "template" : "text";
  const supabase = createServiceClient();
  const { account, accessToken, clubId } = access;

  const result =
    mode === "template"
      ? await sendWhatsAppTemplateMessage({
          phoneNumberId: account.phone_number_id,
          accessToken,
          toWaId: to,
          templateName: String(body.templateName ?? ""),
          languageCode: String(body.languageCode ?? ""),
          bodyParameters: (body.bodyParameters ?? [])
            .map((value) => String(value ?? "").trim())
            .filter(Boolean)
            .map((text) => ({ type: "text" as const, text })),
        })
      : await sendWhatsAppTextMessage({
          phoneNumberId: account.phone_number_id,
          accessToken,
          toWaId: to,
          body: String(body.text ?? ""),
        });

  await insertWhatsAppEvent(supabase, {
    clubId,
    phoneNumberId: account.phone_number_id,
    waMessageId: result.ok ? result.waMessageId : null,
    direction: "outbound",
    eventType: mode === "template" ? "template" : "text",
    peerWaId: to.replace(/\D/g, "") || null,
    processingStatus: result.ok ? "processed" : "failed",
    resultCode: result.ok ? (mode === "template" ? "manual_template" : "manual_text") : result.code ?? "send_failed",
    errorMessage: result.ok ? null : result.error,
  });

  if (!result.ok) {
    return NextResponse.json(
      {
        ok: false,
        error: result.error,
        code: result.code ?? null,
        httpStatus: result.httpStatus,
        testMode: account.is_test_mode,
        hint: account.is_test_mode
          ? "En número de prueba, el destinatario debe estar en la allowlist de Meta y verificado."
          : mode === "text"
            ? "Fuera de la ventana de 24h hace falta una plantilla aprobada."
            : null,
      },
      { status: result.httpStatus >= 400 && result.httpStatus < 600 ? result.httpStatus : 502 }
    );
  }

  return NextResponse.json({
    ok: true,
    waMessageId: result.waMessageId,
    httpStatus: result.httpStatus,
    mode,
    testMode: account.is_test_mode,
  });
}
