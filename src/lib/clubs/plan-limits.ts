import { NextResponse } from "next/server";
import { publicFailureMessage } from "@/lib/api-error";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { ClubContextError, clubIdForUser } from "@/lib/clubs/actor-club";
import { CommercialEventError, recordCommercialEvent } from "@/lib/clubs/commercial-events";
import {
  capabilityOf,
  loadEffectivePlan,
  PlanAccessError,
  type EffectivePlan,
} from "@/lib/clubs/effective-plan";

export class PlanLimitError extends Error {
  readonly status = 403;

  constructor(message: string) {
    super(message);
    this.name = "PlanLimitError";
  }
}

export const PLAN_LIMIT_KEYS = ["courts", "users", "players", "advertisements"] as const;
export type PlanLimitKey = (typeof PLAN_LIMIT_KEYS)[number];

export const PLAN_MODULE_KEYS = [
  "module_reservations",
  "module_classes",
  "module_tournaments",
  "module_packs",
  "module_buffet",
] as const;
export type PlanModuleKey = (typeof PLAN_MODULE_KEYS)[number];

const LABELS: Record<string, string> = {
  courts: "Canchas",
  users: "Usuarios",
  players: "Jugadores",
  advertisements: "Publicidades",
  module_reservations: "Turnos",
  module_classes: "Clases",
  module_tournaments: "Torneos",
  module_packs: "Packs",
  module_buffet: "Cantina",
};

const USAGE_TABLE: Record<Exclude<PlanLimitKey, "users">, string> = {
  courts: "courts",
  players: "players",
  advertisements: "advertisements",
};

function labelOf(plan: EffectivePlan, key: string): string {
  return (plan.assigned ? capabilityOf(plan, key)?.label : null) ?? LABELS[key] ?? key;
}

function unassigned(): string {
  return "Este complejo no tiene un plan asignado.";
}

function excluded(planName: string, label: string): string {
  return `Tu plan ${planName} no incluye ${label}. Si lo necesitás, podés solicitar una ampliación de tu acceso.`;
}

export function readOnlyBlock(plan: EffectivePlan): string | null {
  if (!plan.assigned || plan.status !== "read_only") return null;
  return `El acceso de ${plan.plan.name} está en solo lectura. Podés consultar y cerrar lo que ya estaba abierto.`;
}

/** Null si la operación entra en el plan. El texto nombra el plan, el uso y el tope. */
export function additionBlock(plan: EffectivePlan, key: string, usage: number, adding: number): string | null {
  if (adding <= 0) return null;
  if (!plan.assigned) return unassigned();
  const capability = capabilityOf(plan, key);
  const label = labelOf(plan, key);
  if (!capability || !capability.enabled) return excluded(plan.plan.name, label);
  if (capability.limit == null) return null;
  if (usage + adding <= capability.limit) return null;
  const noun = label.toLowerCase();
  return `Tu plan ${plan.plan.name} permite configurar hasta ${capability.limit} ${noun}. Hoy hay ${usage}. Si necesitás administrar más ${noun}, podés solicitar una ampliación de tu acceso.`;
}

/** Null si el plan habilita el módulo. */
export function moduleBlock(plan: EffectivePlan, key: string): string | null {
  if (!plan.assigned) return unassigned();
  const capability = capabilityOf(plan, key);
  if (capability?.enabled) return null;
  return excluded(plan.plan.name, labelOf(plan, key));
}

export function modulesTurningOn(
  previous: Partial<Record<PlanModuleKey, boolean>>,
  next: Partial<Record<PlanModuleKey, boolean>>,
): PlanModuleKey[] {
  return PLAN_MODULE_KEYS.filter((key) => Boolean(next[key]) && !previous[key]);
}

async function usageOf(service: SupabaseClient, clubId: number, key: PlanLimitKey): Promise<number> {
  if (key === "users") return countUsers(service, clubId);
  const { count, error } = await service
    .from(USAGE_TABLE[key])
    .select("id", { count: "exact", head: true })
    .eq("club_id", clubId);
  if (error) {
    console.error("plan usage:", error);
    throw new PlanAccessError(publicFailureMessage(error), 500);
  }
  return count ?? 0;
}

async function countUsers(service: SupabaseClient, clubId: number): Promise<number> {
  const ids = new Set<string>();
  const page = 1000;
  for (let from = 0; ; from += page) {
    const { data, error } = await service
      .from("user_roles")
      .select("user_id")
      .eq("club_id", clubId)
      .order("user_id", { ascending: true })
      .range(from, from + page - 1);
    if (error) {
      console.error("plan users:", error);
      throw new PlanAccessError(publicFailureMessage(error), 500);
    }
    for (const row of data ?? []) ids.add(String(row.user_id));
    if (!data || data.length < page) break;
  }
  return ids.size;
}

export async function loadPlanUsage(
  service: SupabaseClient,
  clubId: number,
): Promise<Record<PlanLimitKey, number>> {
  const [courts, users, players, advertisements] = await Promise.all([
    usageOf(service, clubId, "courts"),
    usageOf(service, clubId, "users"),
    usageOf(service, clubId, "players"),
    usageOf(service, clubId, "advertisements"),
  ]);
  return { courts, users, players, advertisements };
}

/** Frena la creación cuando el alta pasaría el tope del plan efectivo. */
export async function assertWithinPlan(
  service: SupabaseClient,
  clubId: number,
  key: PlanLimitKey,
  adding = 1,
): Promise<void> {
  if (adding <= 0) return;
  const plan = await loadEffectivePlan(service, clubId);
  const locked = readOnlyBlock(plan);
  if (locked) throw new PlanLimitError(locked);
  const usage = await usageOf(service, clubId, key);
  const message = additionBlock(plan, key, usage, adding);
  if (message) {
    const capability = capabilityOf(plan, key);
    await recordLimitReached(service, clubId, {
      key,
      usage,
      limit: capability?.limit ?? null,
    });
    throw new PlanLimitError(message);
  }
}

/** Frena solo el paso de apagado a encendido. Apagar o dejarlo como está sigue permitido. */
export async function assertModulesTurningOn(
  service: SupabaseClient,
  clubId: number,
  previous: Partial<Record<PlanModuleKey, boolean>>,
  next: Partial<Record<PlanModuleKey, boolean>>,
): Promise<void> {
  const keys = modulesTurningOn(previous, next);
  if (keys.length === 0) return;
  const plan = await loadEffectivePlan(service, clubId);
  const locked = readOnlyBlock(plan);
  if (locked) throw new PlanLimitError(locked);
  for (const key of keys) {
    const message = moduleBlock(plan, key);
    if (message) {
      await recordLimitReached(service, clubId, { key });
      throw new PlanLimitError(message);
    }
  }
}

/** Alta de algo nuevo: cancha, usuario, reserva, torneo, clase, venta, publicidad o pantalla. */
export async function assertClubCanCreate(): Promise<void> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");
  const service = createServiceClient();
  const clubId = await clubIdForUser(service, user.id);
  const plan = await loadEffectivePlan(service, clubId);
  const locked = readOnlyBlock(plan);
  if (locked) throw new PlanLimitError(locked);
}

async function recordLimitReached(
  service: SupabaseClient,
  clubId: number,
  payload: Record<string, unknown>,
): Promise<void> {
  try {
    await recordCommercialEvent(service, { type: "limit_reached", clubId, payload });
  } catch (error) {
    if (error instanceof CommercialEventError && error.missing) return;
    throw error;
  }
}

export function planLimitResponse(error: unknown): NextResponse | null {
  if (
    error instanceof PlanLimitError
    || error instanceof PlanAccessError
    || error instanceof ClubContextError
    || error instanceof CommercialEventError
  ) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  return null;
}
