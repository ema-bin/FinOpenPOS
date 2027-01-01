import type { SupabaseClient } from "@supabase/supabase-js";
import { publicFailureMessage } from "@/lib/api-error";
import { PLATFORM_REQUEST_STATUSES, type PlatformRequestStatus } from "@/lib/clubs/access-request";
import { parsePlatformPlanCode } from "@/lib/clubs/create-club";
import { recordCommercialEvent } from "@/lib/clubs/commercial-events";
import { loadEffectivePlan, type EffectivePlan } from "@/lib/clubs/effective-plan";
import { loadPlanUsage, PLAN_LIMIT_KEYS, type PlanLimitKey } from "@/lib/clubs/plan-limits";

export class PlatformPlanError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "PlatformPlanError";
  }
}

const AUDIT_SCRIPT = "scripts/add-platform-audit.sql";
const REQUEST_SCRIPT = "scripts/add-access-requests.sql";
const PLAN_SCRIPT = "scripts/add-commercial-plans.sql";

type DbError = { code?: string; message?: string } | null;

function mentions(error: DbError, name: string): boolean {
  return new RegExp(name, "i").test(error?.message ?? "");
}

function missingTable(error: DbError, name: string): boolean {
  if (!error) return false;
  if (error.code !== "42P01" && error.code !== "PGRST205" && !/schema cache|does not exist|relation/i.test(error.message ?? "")) {
    return false;
  }
  return mentions(error, name);
}

function raise(error: DbError, fallback: string): void {
  if (!error) return;
  if (error.code === "23505" || /access_requests_one_open|duplicate key/i.test(error.message ?? "")) {
    throw new PlatformPlanError("Ya hay otra solicitud abierta de ese complejo.", 409);
  }
  if (missingTable(error, "platform_audit")) throw new PlatformPlanError(`Falta aplicar ${AUDIT_SCRIPT} en la base.`, 503);
  if (missingTable(error, "access_requests")) throw new PlatformPlanError(`Falta aplicar ${REQUEST_SCRIPT} en la base.`, 503);
  if (
    missingTable(error, "plans")
    || missingTable(error, "club_plan_assignments")
    || missingTable(error, "club_capability_overrides")
    || missingTable(error, "capability_keys")
  ) {
    throw new PlatformPlanError(`Falta aplicar ${PLAN_SCRIPT} en la base.`, 503);
  }
  console.error("platform plan:", error);
  throw new PlatformPlanError(publicFailureMessage(error, fallback), 500);
}

function text(value: unknown, label: string, max: number, required: boolean): string | null {
  if (value == null || value === "") {
    if (required) throw new PlatformPlanError(`${label} es obligatorio`, 400);
    return null;
  }
  if (typeof value !== "string") throw new PlatformPlanError(`${label} no es válido`, 400);
  const trimmed = value.trim();
  if (!trimmed) {
    if (required) throw new PlatformPlanError(`${label} es obligatorio`, 400);
    return null;
  }
  if (trimmed.length > max) throw new PlatformPlanError(`${label} es demasiado largo`, 400);
  return trimmed;
}

export function parseEntityId(value: string): number | null {
  if (!/^\d+$/.test(value)) return null;
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export function parseRequestReview(body: unknown): { status: PlatformRequestStatus; adminNotes: string | null } {
  const raw = (body ?? {}) as Record<string, unknown>;
  if (!(PLATFORM_REQUEST_STATUSES as readonly string[]).includes(String(raw.status))) {
    throw new PlatformPlanError("El estado no es válido", 400);
  }
  return {
    status: raw.status as PlatformRequestStatus,
    adminNotes: text(raw.adminNotes, "Las notas", 2000, false),
  };
}

export function parsePlanAssignment(body: unknown): string {
  const raw = (body ?? {}) as Record<string, unknown>;
  const parsed = parsePlatformPlanCode(raw.planCode);
  if (!parsed.ok) throw new PlatformPlanError(parsed.error, 400);
  if (!parsed.code) throw new PlatformPlanError("Elegí un plan.", 400);
  return parsed.code;
}

export function parsePlanExtension(body: unknown): string | null {
  const raw = (body ?? {}) as Record<string, unknown>;
  if (raw.endsAt == null || raw.endsAt === "") return null;
  if (typeof raw.endsAt !== "string" || Number.isNaN(new Date(raw.endsAt).getTime())) {
    throw new PlatformPlanError("El vencimiento no es válido", 400);
  }
  return new Date(raw.endsAt).toISOString();
}

export function parseCapabilityOverride(body: unknown): {
  capabilityKey: string;
  enabled: boolean;
  limit: number | null;
  reason: string;
  endsAt: string | null;
} {
  const raw = (body ?? {}) as Record<string, unknown>;
  const capabilityKey = text(raw.capabilityKey, "La capacidad", 80, true);
  if (!capabilityKey || !/^[a-z][a-z0-9_]{0,60}$/.test(capabilityKey)) {
    throw new PlatformPlanError("La capacidad no es válida", 400);
  }
  if (typeof raw.enabled !== "boolean") throw new PlatformPlanError("El estado de la capacidad no es válido", 400);
  let limit: number | null = null;
  if (raw.limit != null && raw.limit !== "") {
    const value = Number(raw.limit);
    if (!Number.isInteger(value) || value < 0 || value > 1_000_000) {
      throw new PlatformPlanError("El límite no es válido", 400);
    }
    limit = value;
  }
  const reason = text(raw.reason, "El motivo", 500, true);
  if (!reason) throw new PlatformPlanError("El motivo es obligatorio", 400);
  let endsAt: string | null = null;
  if (raw.endsAt != null && raw.endsAt !== "") {
    if (typeof raw.endsAt !== "string" || Number.isNaN(new Date(raw.endsAt).getTime())) {
      throw new PlatformPlanError("La vigencia no es válida", 400);
    }
    endsAt = new Date(raw.endsAt).toISOString();
  }
  return { capabilityKey, enabled: raw.enabled, limit, reason, endsAt };
}

async function audit(
  service: SupabaseClient,
  actorId: string,
  clubId: number,
  action: string,
  before: unknown,
  after: unknown,
) {
  const written = await service.from("platform_audit").insert({
    actor_id: actorId,
    club_id: clubId,
    action,
    before,
    after,
  }).select("id").maybeSingle();
  raise(written.error, "No se pudo guardar la auditoría");
  if (!written.data) throw new PlatformPlanError("No se pudo guardar la auditoría", 500);
}

/** Cambia el estado y las notas. No toca el plan ni las excepciones. */
export async function reviewAccessRequest(
  service: SupabaseClient,
  actorId: string,
  requestId: number,
  input: { status: PlatformRequestStatus; adminNotes: string | null },
) {
  const current = await service
    .from("access_requests")
    .select("id, club_id, status, admin_notes")
    .eq("id", requestId)
    .maybeSingle();
  raise(current.error, "No se pudo leer la solicitud");
  if (!current.data) throw new PlatformPlanError("No se encontró la solicitud", 404);
  if (current.data.status === "cancelled") {
    throw new PlatformPlanError("La solicitud fue cancelada por el complejo.", 409);
  }

  const same = current.data.status === input.status && (current.data.admin_notes ?? null) === input.adminNotes;
  if (same) return { changed: false as const, clubId: Number(current.data.club_id) };

  const saved = await service
    .from("access_requests")
    .update({
      status: input.status,
      admin_notes: input.adminNotes,
      updated_at: new Date().toISOString(),
    })
    .eq("id", requestId)
    .neq("status", "cancelled")
    .select("id")
    .maybeSingle();
  raise(saved.error, "No se pudo actualizar la solicitud");
  if (!saved.data) throw new PlatformPlanError("La solicitud fue cancelada por el complejo.", 409);

  await audit(service, actorId, Number(current.data.club_id), "request_status", {
    requestId,
    status: current.data.status,
    adminNotes: current.data.admin_notes ?? null,
  }, {
    requestId,
    status: input.status,
    adminNotes: input.adminNotes,
  });
  if (input.status === "approved" && current.data.status !== "approved") {
    await recordCommercialEvent(service, {
      type: "request_approved",
      clubId: Number(current.data.club_id),
      actorId,
      payload: { requestId },
    });
  }
  return { changed: true as const, clubId: Number(current.data.club_id) };
}

/** Cambia el plan del mismo complejo. No modifica el vencimiento ni el estado de una solicitud. */
export async function changeClubPlan(service: SupabaseClient, actorId: string, clubId: number, planCode: string) {
  const next = await service.from("plans").select("id, code, kind").eq("code", planCode).maybeSingle();
  raise(next.error, "No se pudo leer el plan");
  if (!next.data) throw new PlatformPlanError("Ese plan no existe.", 400);

  const assignment = await service
    .from("club_plan_assignments")
    .select("plan_id, starts_at, ends_at, status")
    .eq("club_id", clubId)
    .maybeSingle();
  raise(assignment.error, "No se pudo leer la asignación");
  if (!assignment.data) throw new PlatformPlanError("Este complejo no tiene un plan asignado.", 409);

  const previous = await service
    .from("plans")
    .select("id, code, kind")
    .eq("id", assignment.data.plan_id)
    .maybeSingle();
  raise(previous.error, "No se pudo leer el plan actual");
  if (Number(assignment.data.plan_id) === Number(next.data.id)) return { changed: false as const };

  const saved = await service
    .from("club_plan_assignments")
    .update({
      plan_id: next.data.id,
      assigned_by: actorId,
      updated_at: new Date().toISOString(),
    })
    .eq("club_id", clubId)
    .select("club_id")
    .maybeSingle();
  raise(saved.error, "No se pudo cambiar el plan");
  if (!saved.data) throw new PlatformPlanError("Este complejo no tiene un plan asignado.", 409);

  await audit(service, actorId, clubId, "plan_changed", {
    planId: previous.data ? Number(previous.data.id) : Number(assignment.data.plan_id),
    code: previous.data?.code ?? null,
    kind: previous.data?.kind ?? null,
    endsAt: assignment.data.ends_at,
    status: assignment.data.status,
  }, {
    planId: Number(next.data.id),
    code: next.data.code,
    kind: next.data.kind,
    endsAt: assignment.data.ends_at,
    status: assignment.data.status,
  });
  if (previous.data?.kind === "trial" && next.data.kind !== "trial") {
    await recordCommercialEvent(service, {
      type: "converted_off_trial",
      clubId,
      actorId,
      payload: { fromCode: previous.data.code, toCode: next.data.code },
    });
  }
  return { changed: true as const };
}

/** Cambia solo ends_at. Null lo quita. */
export async function extendClubPlan(service: SupabaseClient, actorId: string, clubId: number, endsAt: string | null) {
  const assignment = await service
    .from("club_plan_assignments")
    .select("starts_at, ends_at, plan_id, status")
    .eq("club_id", clubId)
    .maybeSingle();
  raise(assignment.error, "No se pudo leer la asignación");
  if (!assignment.data) throw new PlatformPlanError("Este complejo no tiene un plan asignado.", 409);
  if (endsAt && new Date(endsAt).getTime() <= new Date(assignment.data.starts_at).getTime()) {
    throw new PlatformPlanError("El vencimiento tiene que ser posterior al inicio.", 400);
  }
  const current = assignment.data.ends_at ?? null;
  if (current === endsAt) return { changed: false as const };

  const saved = await service
    .from("club_plan_assignments")
    .update({ ends_at: endsAt, updated_at: new Date().toISOString() })
    .eq("club_id", clubId)
    .select("club_id")
    .maybeSingle();
  raise(saved.error, "No se pudo guardar el vencimiento");
  if (!saved.data) throw new PlatformPlanError("Este complejo no tiene un plan asignado.", 409);

  await audit(service, actorId, clubId, "assignment_extended", { endsAt: current }, { endsAt });
  return { changed: true as const };
}

export async function setCapabilityOverride(
  service: SupabaseClient,
  actorId: string,
  clubId: number,
  input: { capabilityKey: string; enabled: boolean; limit: number | null; reason: string; endsAt: string | null },
) {
  const key = await service
    .from("capability_keys")
    .select("key, kind, label")
    .eq("key", input.capabilityKey)
    .maybeSingle();
  raise(key.error, "No se pudo leer la capacidad");
  if (!key.data) throw new PlatformPlanError("Esa capacidad no existe.", 400);
  if (key.data.kind === "module" && input.limit != null) {
    throw new PlatformPlanError("Un módulo no tiene tope numérico.", 400);
  }

  const existing = await service
    .from("club_capability_overrides")
    .select("enabled, limit_value, reason, starts_at, ends_at")
    .eq("club_id", clubId)
    .eq("capability_key", input.capabilityKey)
    .maybeSingle();
  raise(existing.error, "No se pudo leer la excepción");

  const saved = await service.from("club_capability_overrides").upsert({
    club_id: clubId,
    capability_key: input.capabilityKey,
    enabled: input.enabled,
    limit_value: input.limit,
    reason: input.reason,
    ends_at: input.endsAt,
    created_by: actorId,
  }, { onConflict: "club_id,capability_key" }).select("id").maybeSingle();
  raise(saved.error, "No se pudo guardar la excepción");
  if (!saved.data) throw new PlatformPlanError("No se pudo guardar la excepción", 500);

  await audit(service, actorId, clubId, "capability_override", existing.data
    ? {
        key: input.capabilityKey,
        enabled: existing.data.enabled,
        limit: existing.data.limit_value,
        reason: existing.data.reason,
        endsAt: existing.data.ends_at,
      }
    : null, {
    key: input.capabilityKey,
    enabled: input.enabled,
    limit: input.limit,
    reason: input.reason,
    endsAt: input.endsAt,
  });
  return { changed: true as const };
}

export async function clearCapabilityOverride(
  service: SupabaseClient,
  actorId: string,
  clubId: number,
  capabilityKey: string,
) {
  const existing = await service
    .from("club_capability_overrides")
    .select("enabled, limit_value, reason, ends_at")
    .eq("club_id", clubId)
    .eq("capability_key", capabilityKey)
    .maybeSingle();
  raise(existing.error, "No se pudo leer la excepción");
  if (!existing.data) throw new PlatformPlanError("Ese complejo no tiene esa excepción.", 404);

  const removed = await service
    .from("club_capability_overrides")
    .delete()
    .eq("club_id", clubId)
    .eq("capability_key", capabilityKey)
    .select("id")
    .maybeSingle();
  raise(removed.error, "No se pudo quitar la excepción");
  if (!removed.data) throw new PlatformPlanError("Ese complejo no tiene esa excepción.", 404);

  await audit(service, actorId, clubId, "capability_override_cleared", {
    key: capabilityKey,
    enabled: existing.data.enabled,
    limit: existing.data.limit_value,
    reason: existing.data.reason,
    endsAt: existing.data.ends_at,
  }, null);
}

async function requesterOf(service: SupabaseClient, userId: string | null) {
  if (!userId) return { name: "", email: "" };
  try {
    const account = await service.auth.admin.getUserById(userId);
    const user = account.data.user;
    return {
      name: String(user?.user_metadata?.full_name ?? user?.email ?? ""),
      email: user?.email ?? "",
    };
  } catch {
    return { name: "", email: "" };
  }
}

function clubName(value: unknown): string {
  if (Array.isArray(value)) return String(value[0]?.name ?? "");
  if (value && typeof value === "object" && "name" in value) return String((value as { name: unknown }).name ?? "");
  return "";
}

export async function listAccessRequests(service: SupabaseClient) {
  const listed = await service
    .from("access_requests")
    .select("id, club_id, status, intent, courts_requested, limits_to_expand, features, comments, contact, created_at, clubs(name)")
    .order("created_at", { ascending: false })
    .limit(100);
  raise(listed.error, "No se pudieron leer las solicitudes");
  const rows = listed.data ?? [];
  return {
    truncated: rows.length >= 100,
    requests: rows.map((row) => ({
      id: Number(row.id),
      clubId: Number(row.club_id),
      clubName: clubName(row.clubs),
      status: String(row.status),
      intent: String(row.intent),
      courtsRequested: row.courts_requested == null ? null : Number(row.courts_requested),
      limitsToExpand: row.limits_to_expand,
      features: row.features,
      comments: row.comments,
      contact: row.contact,
      createdAt: row.created_at,
    })),
  };
}

function usageFor(key: string, usage: Record<PlanLimitKey, number>): number | null {
  return (PLAN_LIMIT_KEYS as readonly string[]).includes(key) ? usage[key as PlanLimitKey] : null;
}

export async function loadAccessRequestDetail(service: SupabaseClient, requestId: number) {
  const current = await service
    .from("access_requests")
    .select("id, club_id, user_id, status, intent, courts_requested, limits_to_expand, features, comments, contact, admin_notes, created_at, clubs(name)")
    .eq("id", requestId)
    .maybeSingle();
  raise(current.error, "No se pudo leer la solicitud");
  if (!current.data) throw new PlatformPlanError("No se encontró la solicitud", 404);

  const clubId = Number(current.data.club_id);
  const [plan, usage, catalog, overrides, auditRows, requester] = await Promise.all([
    loadEffectivePlan(service, clubId),
    loadPlanUsage(service, clubId),
    service.from("capability_keys").select("key, kind, label"),
    service
      .from("club_capability_overrides")
      .select("capability_key, enabled, limit_value, reason, starts_at, ends_at")
      .eq("club_id", clubId),
    service
      .from("platform_audit")
      .select("id, action, before, after, created_at, actor_id")
      .eq("club_id", clubId)
      .order("created_at", { ascending: false })
      .limit(20),
    requesterOf(service, current.data.user_id ? String(current.data.user_id) : null),
  ]);
  raise(catalog.error, "No se pudo leer el catálogo");
  raise(overrides.error, "No se pudieron leer las excepciones");
  const auditReady = !auditRows.error;
  if (auditRows.error && !missingTable(auditRows.error, "platform_audit")) {
    raise(auditRows.error, "No se pudo leer la auditoría");
  }

  return {
    request: {
      id: Number(current.data.id),
      status: String(current.data.status),
      intent: String(current.data.intent),
      courtsRequested: current.data.courts_requested == null ? null : Number(current.data.courts_requested),
      limitsToExpand: current.data.limits_to_expand,
      features: current.data.features,
      comments: current.data.comments,
      contact: current.data.contact,
      adminNotes: current.data.admin_notes,
      createdAt: current.data.created_at,
    },
    club: { id: clubId, name: clubName(current.data.clubs) },
    requester,
    assigned: plan.assigned,
    plan: planView(plan),
    capabilities: plan.assigned
      ? plan.capabilities.map((item) => ({ ...item, usage: usageFor(item.key, usage) }))
      : [],
    catalog: catalog.data ?? [],
    overrides: (overrides.data ?? []).map((row) => ({
      key: String(row.capability_key),
      enabled: Boolean(row.enabled),
      limit: row.limit_value == null ? null : Number(row.limit_value),
      reason: String(row.reason ?? ""),
      startsAt: row.starts_at,
      endsAt: row.ends_at,
    })),
    auditReady,
    audit: auditReady
      ? (auditRows.data ?? []).map((row) => ({
          id: Number(row.id),
          action: String(row.action),
          before: row.before,
          after: row.after,
          createdAt: row.created_at,
          actorId: String(row.actor_id),
        }))
      : [],
  };
}

function planView(plan: EffectivePlan) {
  if (!plan.assigned) return null;
  return {
    name: plan.plan.name,
    code: plan.plan.code,
    kind: plan.plan.kind,
    status: plan.status,
    startsAt: plan.startsAt,
    endsAt: plan.endsAt,
    daysRemaining: plan.daysRemaining,
  };
}
