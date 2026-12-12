import { graphRequest } from "@/lib/whatsapp-cloud/graph";

export type WhatsAppTemplateStatus =
  | "APPROVED"
  | "PENDING"
  | "REJECTED"
  | "PAUSED"
  | "DISABLED"
  | "IN_APPEAL"
  | string;

export type WhatsAppTemplateCategory = "UTILITY" | "MARKETING" | "AUTHENTICATION" | string;

export type WhatsAppMessageTemplate = {
  id: string;
  name: string;
  language: string;
  status: WhatsAppTemplateStatus;
  category: WhatsAppTemplateCategory;
  components?: unknown[];
};

export type ListTemplatesResult =
  | { ok: true; templates: WhatsAppMessageTemplate[]; httpStatus: number }
  | { ok: false; error: string; httpStatus: number; code?: string; raw?: unknown };

export type CreateTemplateInput = {
  wabaId: string;
  accessToken: string;
  name: string;
  language: string;
  category: "UTILITY" | "MARKETING" | "AUTHENTICATION";
  bodyText: string;
  /** Ejemplos para variables {{1}}, {{2}}, ... en el mismo orden. */
  bodyExamples?: string[];
  fetchImpl?: typeof fetch;
};

export type CreateTemplateResult =
  | { ok: true; id: string | null; status: string | null; httpStatus: number; raw: unknown }
  | { ok: false; error: string; httpStatus: number; code?: string; raw?: unknown };

/**
 * Lista plantillas de la WABA (whatsapp_business_management).
 * GET /{WABA_ID}/message_templates
 */
export async function listWhatsAppMessageTemplates(input: {
  wabaId: string;
  accessToken: string;
  fetchImpl?: typeof fetch;
}): Promise<ListTemplatesResult> {
  const wabaId = input.wabaId.trim();
  if (!wabaId) {
    return { ok: false, error: "Falta WABA ID en la cuenta del complejo", httpStatus: 400, code: "waba_missing" };
  }

  const result = await graphRequest<{ data?: WhatsAppMessageTemplate[] }>({
    path: `${encodeURIComponent(wabaId)}/message_templates`,
    accessToken: input.accessToken,
    method: "GET",
    searchParams: {
      fields: "id,name,language,status,category,components",
      limit: "100",
    },
    fetchImpl: input.fetchImpl,
  });

  if (!result.ok) {
    return {
      ok: false,
      error: result.error,
      httpStatus: result.httpStatus,
      code: result.code,
      raw: result.raw,
    };
  }

  return {
    ok: true,
    templates: Array.isArray(result.data.data) ? result.data.data : [],
    httpStatus: result.httpStatus,
  };
}

/**
 * Crea una plantilla de texto (BODY) en la WABA.
 * POST /{WABA_ID}/message_templates
 */
export async function createWhatsAppTextTemplate(
  input: CreateTemplateInput
): Promise<CreateTemplateResult> {
  const wabaId = input.wabaId.trim();
  const name = input.name.trim().toLowerCase();
  const language = input.language.trim();
  const bodyText = input.bodyText.trim();

  if (!wabaId) {
    return { ok: false, error: "Falta WABA ID en la cuenta del complejo", httpStatus: 400, code: "waba_missing" };
  }
  if (!/^[a-z0-9_]+$/.test(name)) {
    return {
      ok: false,
      error: "El nombre debe ser minúsculas, números y guiones bajos (ej. turno_confirmado)",
      httpStatus: 400,
      code: "invalid_name",
    };
  }
  if (!language) {
    return { ok: false, error: "Idioma requerido", httpStatus: 400, code: "invalid_language" };
  }
  if (!bodyText) {
    return { ok: false, error: "El contenido del mensaje es requerido", httpStatus: 400, code: "invalid_body" };
  }

  const placeholders = bodyText.match(/\{\{\d+\}\}/g) ?? [];
  const uniquePlaceholders = Array.from(new Set(placeholders));
  if (uniquePlaceholders.length > 0) {
    const examples = (input.bodyExamples ?? []).map((value) => value.trim()).filter(Boolean);
    if (examples.length < uniquePlaceholders.length) {
      return {
        ok: false,
        error: `La plantilla tiene ${uniquePlaceholders.length} variable(s); indicá un valor de ejemplo por cada una`,
        httpStatus: 400,
        code: "examples_required",
      };
    }
  }

  const bodyComponent: Record<string, unknown> = {
    type: "BODY",
    text: bodyText,
  };
  if (uniquePlaceholders.length > 0) {
    bodyComponent.example = {
      body_text: [(input.bodyExamples ?? []).map((value) => value.trim()).filter(Boolean)],
    };
  }

  const result = await graphRequest<{ id?: string; status?: string }>({
    path: `${encodeURIComponent(wabaId)}/message_templates`,
    accessToken: input.accessToken,
    method: "POST",
    body: {
      name,
      language,
      category: input.category,
      components: [bodyComponent],
    },
    fetchImpl: input.fetchImpl,
  });

  if (!result.ok) {
    return {
      ok: false,
      error: result.error,
      httpStatus: result.httpStatus,
      code: result.code,
      raw: result.raw,
    };
  }

  return {
    ok: true,
    id: result.data.id ?? null,
    status: result.data.status ?? null,
    httpStatus: result.httpStatus,
    raw: result.data,
  };
}
