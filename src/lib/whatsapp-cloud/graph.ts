import { whatsappGraphApiVersion } from "@/lib/whatsapp-cloud/config";

export function graphApiUrl(path: string): string {
  const version = whatsappGraphApiVersion().replace(/^\/+|\/+$/g, "");
  const cleaned = path.replace(/^\/+/, "");
  return `https://graph.facebook.com/${version}/${cleaned}`;
}

export type GraphErrorPayload = {
  error?: {
    message?: string;
    type?: string;
    code?: number;
    error_subcode?: number;
    error_user_msg?: string;
    fbtrace_id?: string;
  };
};

export type GraphRequestResult<T> =
  | { ok: true; data: T; httpStatus: number }
  | {
      ok: false;
      error: string;
      httpStatus: number;
      code?: string;
      metaCode?: number;
      raw?: unknown;
    };

/**
 * Llama a Graph API con Bearer token. No loguea el token.
 */
export async function graphRequest<T>(input: {
  path: string;
  accessToken: string;
  method?: "GET" | "POST" | "DELETE";
  body?: unknown;
  searchParams?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
}): Promise<GraphRequestResult<T>> {
  if (!input.accessToken) {
    return { ok: false, error: "Access token ausente", httpStatus: 401, code: "token_missing" };
  }

  const url = new URL(graphApiUrl(input.path));
  for (const [key, value] of Object.entries(input.searchParams ?? {})) {
    if (value != null && value !== "") url.searchParams.set(key, value);
  }

  const fetchImpl = input.fetchImpl ?? fetch;
  let response: Response;
  try {
    response = await fetchImpl(url.toString(), {
      method: input.method ?? "GET",
      headers: {
        Authorization: `Bearer ${input.accessToken}`,
        ...(input.body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: input.body !== undefined ? JSON.stringify(input.body) : undefined,
    });
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Error de red con Meta",
      httpStatus: 0,
      code: "network",
    };
  }

  const payload = (await response.json().catch(() => ({}))) as T & GraphErrorPayload;
  if (!response.ok) {
    const message =
      payload.error?.error_user_msg ||
      payload.error?.message ||
      `Meta respondió ${response.status}`;
    const code =
      response.status === 401 || response.status === 403
        ? "token_invalid"
        : payload.error?.type ?? `http_${response.status}`;
    return {
      ok: false,
      error: message,
      httpStatus: response.status,
      code,
      metaCode: payload.error?.code,
      raw: payload,
    };
  }

  return { ok: true, data: payload, httpStatus: response.status };
}
