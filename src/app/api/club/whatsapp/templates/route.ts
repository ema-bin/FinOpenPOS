export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { requirePlatformWhatsAppAccess } from "@/lib/whatsapp-cloud/platform-access";
import {
  createWhatsAppTextTemplate,
  listWhatsAppMessageTemplates,
} from "@/lib/whatsapp-cloud/templates";

/** GET: lista plantillas de la WABA del complejo. */
export async function GET() {
  const access = await requirePlatformWhatsAppAccess();
  if (!access.ok) return access.response;

  if (!access.account.waba_id) {
    return NextResponse.json(
      { error: "La cuenta no tiene WABA ID configurado" },
      { status: 400 }
    );
  }

  const result = await listWhatsAppMessageTemplates({
    wabaId: access.account.waba_id,
    accessToken: access.accessToken,
  });

  if (!result.ok) {
    return NextResponse.json(
      {
        ok: false,
        error: result.error,
        code: result.code ?? null,
        httpStatus: result.httpStatus,
      },
      { status: result.httpStatus >= 400 && result.httpStatus < 600 ? result.httpStatus : 502 }
    );
  }

  return NextResponse.json({
    ok: true,
    templates: result.templates,
    wabaId: access.account.waba_id,
    testMode: access.account.is_test_mode,
  });
}

type CreateBody = {
  name?: string;
  language?: string;
  category?: "UTILITY" | "MARKETING" | "AUTHENTICATION";
  bodyText?: string;
  bodyExamples?: string[];
};

/** POST: solicita creación de plantilla de texto en Meta. */
export async function POST(request: Request) {
  const access = await requirePlatformWhatsAppAccess();
  if (!access.ok) return access.response;

  if (!access.account.waba_id) {
    return NextResponse.json(
      { error: "La cuenta no tiene WABA ID configurado" },
      { status: 400 }
    );
  }

  let body: CreateBody;
  try {
    body = (await request.json()) as CreateBody;
  } catch {
    return NextResponse.json({ error: "JSON inválido" }, { status: 400 });
  }

  const category = body.category ?? "UTILITY";
  if (!["UTILITY", "MARKETING", "AUTHENTICATION"].includes(category)) {
    return NextResponse.json({ error: "Categoría inválida" }, { status: 400 });
  }

  const result = await createWhatsAppTextTemplate({
    wabaId: access.account.waba_id,
    accessToken: access.accessToken,
    name: String(body.name ?? ""),
    language: String(body.language ?? "es"),
    category,
    bodyText: String(body.bodyText ?? ""),
    bodyExamples: Array.isArray(body.bodyExamples)
      ? body.bodyExamples.map((value) => String(value ?? ""))
      : [],
  });

  if (!result.ok) {
    return NextResponse.json(
      {
        ok: false,
        error: result.error,
        code: result.code ?? null,
        httpStatus: result.httpStatus,
        meta: result.raw ?? null,
      },
      { status: result.httpStatus >= 400 && result.httpStatus < 600 ? result.httpStatus : 502 }
    );
  }

  return NextResponse.json({
    ok: true,
    id: result.id,
    status: result.status,
    httpStatus: result.httpStatus,
    meta: result.raw,
  });
}
