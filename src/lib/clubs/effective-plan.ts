import type { SupabaseClient } from "@supabase/supabase-js";

export class PlanAccessError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "PlanAccessError";
  }
}

export type PlanKind = "trial" | "legacy" | "commercial";
export type CapabilityKind = "limit" | "module";
export type AssignmentStatus = "active" | "read_only";
export type ExpiryBehavior = "none" | "read_only";
export type CapabilitySource = "plan" | "override";

export type EffectiveCapability = {
  key: string;
  kind: CapabilityKind;
  label: string;
  enabled: boolean;
  /** null es sin tope. El cero es un tope real. */
  limit: number | null;
  source: CapabilitySource;
};

export type AssignedPlan = {
  assigned: true;
  clubId: number;
  plan: {
    id: number;
    code: string;
    name: string;
    kind: PlanKind;
    expiryBehavior: ExpiryBehavior;
  };
  status: AssignmentStatus;
  startsAt: string;
  endsAt: string | null;
  /** null si el plan no vence. Cero si la fecha ya pasó. */
  daysRemaining: number | null;
  capabilities: EffectiveCapability[];
};

export type EffectivePlan = { assigned: false; clubId: number } | AssignedPlan;

export type PlanSnapshot = AssignedPlan["plan"];

export type CatalogKey = {
  key: string;
  kind: CapabilityKind;
  label: string;
};

export type CapabilitySnapshot = CatalogKey & {
  enabled: boolean;
  limit: number | null;
};

export type OverrideSnapshot = {
  key: string;
  enabled: boolean;
  limit: number | null;
  startsAt: string;
  endsAt: string | null;
};

export type AssignmentSnapshot = {
  startsAt: string;
  endsAt: string | null;
  status: AssignmentStatus;
};

const CAPABILITY_ORDER = [
  "courts",
  "users",
  "players",
  "advertisements",
  "module_reservations",
  "module_classes",
  "module_tournaments",
  "module_packs",
  "module_buffet",
];

const DAY_MS = 86_400_000;

type DbError = { code?: string; message?: string } | null;

function missingCatalog(error: DbError): boolean {
  if (!error) return false;
  if (error.code === "42P01" || error.code === "PGRST205") return true;
  return /plans|capability_keys|plan_capabilities|club_plan_assignments|club_capability_overrides/i.test(error.message ?? "")
    && /schema cache|does not exist|relation/i.test(error.message ?? "");
}

function fail(error: DbError): void {
  if (!error) return;
  throw new PlanAccessError(
    missingCatalog(error) ? "Falta aplicar scripts/add-commercial-plans.sql en la base." : error.message ?? "No se pudo leer el plan",
    missingCatalog(error) ? 503 : 500
  );
}

function asKind(value: unknown): PlanKind {
  if (value === "trial" || value === "legacy" || value === "commercial") return value;
  throw new PlanAccessError("El plan tiene un tipo desconocido.", 500);
}

function asExpiry(value: unknown): ExpiryBehavior {
  if (value === "none" || value === "read_only") return value;
  throw new PlanAccessError("El plan tiene un vencimiento desconocido.", 500);
}

function asStatus(value: unknown): AssignmentStatus {
  if (value === "active" || value === "read_only") return value;
  throw new PlanAccessError("La asignación tiene un estado desconocido.", 500);
}

function asCapabilityKind(value: unknown, key: string): CapabilityKind {
  if (value === "limit" || value === "module") return value;
  throw new PlanAccessError(`La capacidad ${key} no tiene un tipo válido.`, 500);
}

function asLimit(value: unknown): number | null {
  if (value == null || value === "") return null;
  const limit = Number(value);
  if (!Number.isInteger(limit) || limit < 0) {
    throw new PlanAccessError("Hay un límite de plan que no es un entero.", 500);
  }
  return limit;
}

function time(value: string): number {
  const parsed = new Date(value).getTime();
  if (Number.isNaN(parsed)) throw new PlanAccessError("Hay una fecha de plan que no se puede leer.", 500);
  return parsed;
}

/** Días enteros que faltan. Sin fecha no hay cuenta regresiva. */
export function daysRemaining(endsAt: string | null, now: Date): number | null {
  if (!endsAt) return null;
  const diff = time(endsAt) - now.getTime();
  if (diff <= 0) return 0;
  return Math.ceil(diff / DAY_MS);
}

function overrideIsCurrent(override: OverrideSnapshot, now: Date): boolean {
  if (time(override.startsAt) > now.getTime()) return false;
  if (!override.endsAt) return true;
  return time(override.endsAt) > now.getTime();
}

/** El Trial se deduce del plan asignado. Una excepción vigente pisa la capacidad del plan. */
export function resolveEffectivePlan(input: {
  clubId: number;
  assignment: AssignmentSnapshot | null;
  plan: PlanSnapshot | null;
  catalog: CatalogKey[];
  capabilities: Array<Pick<CapabilitySnapshot, "key" | "enabled" | "limit">>;
  overrides: OverrideSnapshot[];
  now: Date;
}): EffectivePlan {
  if (!input.assignment) return { assigned: false, clubId: input.clubId };
  if (!input.plan) throw new PlanAccessError("El complejo tiene una asignación sin plan.", 500);

  const catalog = new Map(input.catalog.map((item) => [item.key, item]));
  const granted = new Map(input.capabilities.map((item) => [item.key, item]));
  const active = new Map(
    input.overrides.filter((item) => overrideIsCurrent(item, input.now)).map((item) => [item.key, item])
  );
  const keys = new Set<string>(Array.from(granted.keys()).concat(Array.from(active.keys())));

  const capabilities = Array.from(keys).map((key) => {
    const meta = catalog.get(key);
    if (!meta) throw new PlanAccessError(`La capacidad ${key} no está en el catálogo.`, 500);
    const base = granted.get(key);
    if (active.has(key)) {
      const override = active.get(key)!;
      return {
        key,
        kind: meta.kind,
        label: meta.label,
        enabled: override.enabled,
        limit: override.limit,
        source: "override" as const,
      };
    }
    return {
      key,
      kind: meta.kind,
      label: meta.label,
      enabled: base?.enabled ?? false,
      limit: base?.limit ?? null,
      source: "plan" as const,
    };
  });

  capabilities.sort((a, b) => {
    const left = CAPABILITY_ORDER.indexOf(a.key);
    const right = CAPABILITY_ORDER.indexOf(b.key);
    return (left === -1 ? CAPABILITY_ORDER.length : left) - (right === -1 ? CAPABILITY_ORDER.length : right);
  });

  return {
    assigned: true,
    clubId: input.clubId,
    plan: input.plan,
    status: input.assignment.status,
    startsAt: input.assignment.startsAt,
    endsAt: input.assignment.endsAt,
    daysRemaining: daysRemaining(input.assignment.endsAt, input.now),
    capabilities,
  };
}

export function isTrialAccess(plan: EffectivePlan): plan is AssignedPlan {
  return plan.assigned && plan.plan.kind === "trial";
}

export function capabilityOf(plan: EffectivePlan, key: string): EffectiveCapability | null {
  if (!plan.assigned) return null;
  return plan.capabilities.find((item) => item.key === key) ?? null;
}

/** Texto del chip. Null cuando el complejo no está en un plan Trial. */
export function trialIndicatorLabel(plan: EffectivePlan): string | null {
  if (!isTrialAccess(plan)) return null;
  if (plan.endsAt == null || plan.daysRemaining == null) return "Trial · Acceso gratuito de lanzamiento";
  if (plan.daysRemaining <= 0) return "Trial · acceso vencido";
  if (plan.daysRemaining === 1) return "Trial · 1 día restante";
  return `Trial · ${plan.daysRemaining} días restantes`;
}

type AssignmentRow = {
  plan_id: number;
  starts_at: string;
  ends_at: string | null;
  status: string;
};

type PlanRow = {
  id: number;
  code: string;
  name: string;
  kind: string;
  expiry_behavior: string;
};

type KeyRow = { key: string; kind: string; label: string };
type CapabilityRow = { capability_key: string; enabled: boolean; limit_value: number | null };
type OverrideRow = {
  capability_key: string;
  enabled: boolean;
  limit_value: number | null;
  starts_at: string;
  ends_at: string | null;
};

export async function loadEffectivePlan(
  service: SupabaseClient,
  clubId: number,
  now = new Date()
): Promise<EffectivePlan> {
  const assignment = await service
    .from("club_plan_assignments")
    .select("plan_id, starts_at, ends_at, status")
    .eq("club_id", clubId)
    .maybeSingle();
  fail(assignment.error);
  const row = assignment.data as AssignmentRow | null;
  if (!row) return { assigned: false, clubId };

  const [plan, keys, capabilities, overrides] = await Promise.all([
    service.from("plans").select("id, code, name, kind, expiry_behavior").eq("id", row.plan_id).maybeSingle(),
    service.from("capability_keys").select("key, kind, label"),
    service.from("plan_capabilities").select("capability_key, enabled, limit_value").eq("plan_id", row.plan_id),
    service
      .from("club_capability_overrides")
      .select("capability_key, enabled, limit_value, starts_at, ends_at")
      .eq("club_id", clubId),
  ]);
  fail(plan.error);
  fail(keys.error);
  fail(capabilities.error);
  fail(overrides.error);

  const planRow = plan.data as PlanRow | null;
  const keyRows = (keys.data ?? []) as KeyRow[];
  const capabilityRows = (capabilities.data ?? []) as CapabilityRow[];

  return resolveEffectivePlan({
    clubId,
    now,
    assignment: {
      startsAt: row.starts_at,
      endsAt: row.ends_at,
      status: asStatus(row.status),
    },
    plan: planRow
      ? {
          id: Number(planRow.id),
          code: planRow.code,
          name: planRow.name,
          kind: asKind(planRow.kind),
          expiryBehavior: asExpiry(planRow.expiry_behavior),
        }
      : null,
    catalog: keyRows.map((item) => ({
      key: item.key,
      kind: asCapabilityKind(item.kind, item.key),
      label: item.label,
    })),
    capabilities: capabilityRows.map((item) => ({
      key: item.capability_key,
      enabled: Boolean(item.enabled),
      limit: asLimit(item.limit_value),
    })),
    overrides: ((overrides.data ?? []) as OverrideRow[]).map((item) => ({
      key: item.capability_key,
      enabled: Boolean(item.enabled),
      limit: asLimit(item.limit_value),
      startsAt: item.starts_at,
      endsAt: item.ends_at,
    })),
  });
}
