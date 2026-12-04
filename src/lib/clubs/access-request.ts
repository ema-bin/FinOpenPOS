export const OPEN_REQUEST_STATUSES = ["pending", "in_review", "contacted"] as const;
export const PLATFORM_REQUEST_STATUSES = ["in_review", "contacted", "approved", "rejected"] as const;
export type PlatformRequestStatus = (typeof PLATFORM_REQUEST_STATUSES)[number];

export type AccessRequestStatus =
  | (typeof OPEN_REQUEST_STATUSES)[number]
  | "approved"
  | "rejected"
  | "cancelled";

export type AccessRequestInput = {
  courtsRequested: number | null;
  limitsToExpand: string | null;
  features: string | null;
  comments: string | null;
  contact: string | null;
  /** Presente cuando la solicitud nace de un tope. Si no, es acceso completo. */
  capabilityKey: string | null;
};

const STATUS_LABELS: Record<AccessRequestStatus, string> = {
  pending: "Pendiente",
  in_review: "En revisión",
  contacted: "Contactado",
  approved: "Aprobado",
  rejected: "Rechazado",
  cancelled: "Cancelado",
};

export function accessRequestStatusLabel(status: string): string {
  return status in STATUS_LABELS ? STATUS_LABELS[status as AccessRequestStatus] : status;
}

export function isOpenAccessRequest(status: string): boolean {
  return (OPEN_REQUEST_STATUSES as readonly string[]).includes(status);
}

function optionalText(value: unknown, label: string, max: number): string | null | { error: string } {
  if (value == null || value === "") return null;
  if (typeof value !== "string") return { error: `${label} no es válido` };
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.length > max) return { error: `${label} es demasiado largo` };
  return trimmed;
}

function failed(value: unknown): value is { error: string } {
  return typeof value === "object" && value != null && "error" in value;
}

/** Todos los campos son opcionales. No cambia el plan. */
export function parseAccessRequest(body: unknown): { ok: true; value: AccessRequestInput } | { ok: false; error: string } {
  const raw = (body ?? {}) as Record<string, unknown>;
  let courtsRequested: number | null = null;
  if (raw.courtsRequested != null && raw.courtsRequested !== "") {
    const courts = Number(raw.courtsRequested);
    if (!Number.isInteger(courts) || courts < 0 || courts > 10000) {
      return { ok: false, error: "Las canchas pedidas no son válidas" };
    }
    courtsRequested = courts;
  }
  const limitsToExpand = optionalText(raw.limitsToExpand, "Los límites", 500);
  const features = optionalText(raw.features, "Las funcionalidades", 500);
  const comments = optionalText(raw.comments, "Los comentarios", 1000);
  const contact = optionalText(raw.contact, "El contacto", 200);
  const invalid = [limitsToExpand, features, comments, contact].find(failed);
  if (invalid) return { ok: false, error: invalid.error };
  let capabilityKey: string | null = null;
  if (raw.capabilityKey != null && raw.capabilityKey !== "") {
    if (typeof raw.capabilityKey !== "string" || !/^[a-z][a-z0-9_]{0,60}$/.test(raw.capabilityKey)) {
      return { ok: false, error: "La capacidad no es válida" };
    }
    capabilityKey = raw.capabilityKey;
  }
  return {
    ok: true,
    value: {
      courtsRequested,
      limitsToExpand: limitsToExpand as string | null,
      features: features as string | null,
      comments: comments as string | null,
      contact: contact as string | null,
      capabilityKey,
    },
  };
}
