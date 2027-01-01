import type { SupabaseClient } from "@supabase/supabase-js";
import { publicFailureMessage } from "@/lib/api-error";
import type { ClubAltaInput } from "@/lib/clubs/parse-club-alta";
import { CommercialEventError, recordCommercialEvent } from "@/lib/clubs/commercial-events";
import { PlanAccessError } from "@/lib/clubs/effective-plan";
import { assertModulesTurningOn, assertWithinPlan, PlanLimitError } from "@/lib/clubs/plan-limits";

export class ClubAltaError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "ClubAltaError";
  }
}

function altaDbFailure(error: { message?: string } | null | undefined, fallback: string): ClubAltaError {
  console.error("create club:", error);
  return new ClubAltaError(publicFailureMessage(error, fallback), 500);
}

const PAYMENT_LISTS = [
  ["courts", "COURT"],
  ["buffet", "BAR"],
  ["classes", "CLASSES"],
  ["tournaments", "TOURNAMENT"],
] as const;

function duplicateUser(message: string): boolean {
  return /already|registered|exists|duplicate/i.test(message);
}

function missingPlans(error: { code?: string; message?: string }): boolean {
  if (error.code === "42P01" || error.code === "PGRST205") return true;
  return /plans|club_plan_assignments/i.test(error.message ?? "")
    && /schema cache|does not exist|relation/i.test(error.message ?? "");
}

export type ClubPlanChoice =
  | { source: "signup" }
  | { source: "platform"; code?: string | null };

/** El registro autogestionado no acepta un código de plan. Siempre usa el Trial vigente. */
export function parsePlatformPlanCode(
  value: unknown
): { ok: true; code: string | null } | { ok: false; error: string } {
  if (value == null || value === "") return { ok: true, code: null };
  if (typeof value !== "string") return { ok: false, error: "El plan no es válido" };
  const code = value.trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9_-]{0,40}$/.test(code)) return { ok: false, error: "El plan no es válido" };
  return { ok: true, code };
}

function planLookup(choice: ClubPlanChoice): { column: "code" | "is_current_trial"; value: string | boolean } {
  if (choice.source === "signup") return { column: "is_current_trial", value: true };
  return { column: "code", value: choice.code || "legacy" };
}

export async function assignClubPlan(
  service: SupabaseClient,
  clubId: number,
  actorId: string,
  choice: ClubPlanChoice
) {
  const lookup = planLookup(choice);
  const { data: plan, error: planError } = await service
    .from("plans")
    .select("id, code, kind")
    .eq(lookup.column, lookup.value)
    .maybeSingle();
  if (planError) {
    throw new ClubAltaError(
      missingPlans(planError) ? "Falta aplicar scripts/add-commercial-plans.sql en la base." : publicFailureMessage(planError),
      missingPlans(planError) ? 503 : 500
    );
  }
  if (!plan) {
    if (choice.source === "signup") {
      throw new ClubAltaError("Falta el plan Trial vigente. Corré scripts/add-commercial-plans.sql.", 503);
    }
    if (choice.source === "platform" && choice.code) {
      throw new ClubAltaError("Ese plan no existe.", 400);
    }
    throw new ClubAltaError("Falta el plan Legacy. Corré scripts/add-commercial-plans.sql.", 503);
  }

  const { error } = await service.from("club_plan_assignments").insert({
    club_id: clubId,
    plan_id: plan.id,
    status: "active",
    assigned_by: actorId,
  });
  if (error) {
    throw new ClubAltaError(
      missingPlans(error) ? "Falta aplicar scripts/add-commercial-plans.sql en la base." : publicFailureMessage(error),
      missingPlans(error) ? 503 : 500
    );
  }
  return {
    id: Number(plan.id),
    code: String(plan.code ?? ""),
    kind: String(plan.kind ?? ""),
  };
}

/** El alta de plataforma, cuando no elige plan, deja el complejo en Legacy. */
export async function assignLegacyPlan(service: SupabaseClient, clubId: number, actorId: string) {
  await assignClubPlan(service, clubId, actorId, { source: "platform" });
}

async function discardClub(service: SupabaseClient, clubId: number) {
  const { data: roles } = await service.from("roles").select("id").eq("club_id", clubId);
  const roleIds = (roles ?? []).map((role) => role.id as number);
  if (roleIds.length > 0) {
    await service.from("role_permissions").delete().in("role_id", roleIds);
  }
  await service.from("roles").delete().eq("club_id", clubId);
  await service.from("whatsapp_message_templates").delete().eq("club_id", clubId);
  await service.from("whatsapp_cloud_events").delete().eq("club_id", clubId);
  await service.from("club_whatsapp_accounts").delete().eq("club_id", clubId);
  await service.from("tournament_ranking_point_rules").delete().eq("club_id", clubId);
  await service.from("club_capability_overrides").delete().eq("club_id", clubId);
  await service.from("club_plan_assignments").delete().eq("club_id", clubId);
  await service.from("courts").delete().eq("club_id", clubId);
  await service.from("payment_methods").delete().eq("club_id", clubId);
  await service.from("user_roles").delete().eq("club_id", clubId);
  await service.from("clubs").delete().eq("id", clubId);
}

export async function createClub(
  service: SupabaseClient,
  input: ClubAltaInput,
  actorId: string,
  choice: ClubPlanChoice = { source: "platform" }
): Promise<{ id: number }> {
  const created = await service.auth.admin.createUser({
    email: input.admin.email,
    password: input.admin.password,
    email_confirm: true,
    user_metadata: { full_name: input.admin.name },
  });
  if (created.error || !created.data.user) {
    const message = created.error?.message ?? "No se pudo crear el admin";
    throw new ClubAltaError(
      duplicateUser(message) ? "Ya existe un usuario con ese email" : publicFailureMessage(created.error, "No se pudo crear el admin"),
      duplicateUser(message) ? 409 : 500
    );
  }
  const adminId = created.data.user.id;

  const { data: source, error: sourceError } = await service
    .from("clubs")
    .select("id")
    .order("id", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (sourceError || !source) {
    await service.auth.admin.deleteUser(adminId);
    throw altaDbFailure(sourceError, "No hay un complejo de origen");
  }

  const { data: club, error: clubError } = await service
    .from("clubs")
    .insert({ ...input.settings, is_active: true })
    .select("id")
    .single();
  if (clubError || !club) {
    await service.auth.admin.deleteUser(adminId);
    throw altaDbFailure(clubError, "No se pudo crear el complejo");
  }
  const clubId = Number(club.id);

  const assignerId = choice.source === "signup" ? adminId : actorId;

  try {
    const assigned = await assignClubPlan(service, clubId, assignerId, choice);
    await assertWithinPlan(service, clubId, "users", 1);
    await assertModulesTurningOn(service, clubId, {}, input.settings);
    await copyRoles(service, Number(source.id), clubId, adminId, assignerId);
    await copyTemplates(service, Number(source.id), clubId, adminId);
    await copyRankingRules(service, Number(source.id), clubId, input.points);
    await assertWithinPlan(service, clubId, "courts", input.courts.length);
    await insertCourts(service, clubId, adminId, input.courts);
    await insertPayments(service, clubId, adminId, input);
    if (choice.source === "signup" && assigned.kind === "trial") {
      await recordCommercialEvent(service, {
        type: "trial_activated",
        clubId,
        actorId: assignerId,
        payload: { planId: assigned.id, code: assigned.code },
      });
    }
  } catch (error) {
    await discardClub(service, clubId);
    await service.auth.admin.deleteUser(adminId);
    if (error instanceof ClubAltaError) throw error;
    if (error instanceof PlanLimitError) throw new ClubAltaError(error.message, error.status);
    if (error instanceof PlanAccessError) throw new ClubAltaError(error.message, error.status);
    if (error instanceof CommercialEventError) throw new ClubAltaError(error.message, error.status);
    throw altaDbFailure(
      error instanceof Error ? error : { message: "No se pudo crear el complejo" },
      "No se pudo crear el complejo"
    );
  }

  return { id: clubId };
}

/** Alta autogestionada: el plan sale de is_current_trial, no de un código enviado por el cliente. */
export async function createSignupClub(
  service: SupabaseClient,
  input: ClubAltaInput
): Promise<{ id: number }> {
  return createClub(service, input, "", { source: "signup" });
}

async function copyRoles(
  service: SupabaseClient,
  sourceId: number,
  clubId: number,
  adminId: string,
  actorId: string
) {
  const { data: roles, error } = await service
    .from("roles")
    .select("id, name, description, is_system")
    .eq("club_id", sourceId);
  if (error) throw altaDbFailure(error, "No se pudo completar el alta del complejo");
  const sourceRoles = roles ?? [];
  const system = sourceRoles.find((role) => role.is_system);
  if (!system) throw new ClubAltaError("El complejo de origen no tiene un rol Admin", 500);

  const copied = new Map<number, number>();
  for (const role of sourceRoles) {
    const { data: created, error: insertError } = await service
      .from("roles")
      .insert({
        name: role.name,
        description: role.description,
        is_system: role.is_system,
        club_id: clubId,
      })
      .select("id")
      .single();
    if (insertError || !created) throw altaDbFailure(insertError, "No se pudieron copiar los roles");
    copied.set(role.id as number, created.id as number);
  }

  const sourceIds = Array.from(copied.keys());
  const { data: grants, error: grantsError } = await service
    .from("role_permissions")
    .select("role_id, permission, access")
    .in("role_id", sourceIds);
  if (grantsError) throw altaDbFailure(grantsError, "No se pudieron copiar los permisos");
  if ((grants ?? []).length > 0) {
    const { error: copyError } = await service.from("role_permissions").insert(
      (grants ?? []).map((grant) => ({
        role_id: copied.get(grant.role_id as number),
        permission: grant.permission,
        access: grant.access,
      }))
    );
    if (copyError) throw altaDbFailure(copyError, "No se pudieron copiar los roles");
  }

  const adminRoleId = copied.get(system.id as number);
  const { error: assignError } = await service.from("user_roles").insert({
    user_id: adminId,
    role_id: adminRoleId,
    club_id: clubId,
    assigned_by: actorId,
  });
  if (assignError) throw altaDbFailure(assignError, "No se pudo asignar el rol Admin");
}

async function copyTemplates(service: SupabaseClient, sourceId: number, clubId: number, adminId: string) {
  const { data, error } = await service
    .from("whatsapp_message_templates")
    .select("kind, name, body")
    .eq("club_id", sourceId);
  if (error) throw altaDbFailure(error, "No se pudo completar el alta del complejo");
  if ((data ?? []).length === 0) return;
  const { error: insertError } = await service.from("whatsapp_message_templates").insert(
    (data ?? []).map((row) => ({
      kind: row.kind,
      name: row.name,
      body: row.body,
      user_uid: adminId,
      club_id: clubId,
    }))
  );
  if (insertError) throw altaDbFailure(insertError, "No se pudo completar el alta del complejo");
}

async function copyRankingRules(
  service: SupabaseClient,
  sourceId: number,
  clubId: number,
  points?: { round_reached: string; points: number }[]
) {
  const chosen = new Map((points ?? []).map((rule) => [rule.round_reached, rule.points]));
  const { data, error } = await service
    .from("tournament_ranking_point_rules")
    .select("round_reached, points, display_order")
    .eq("club_id", sourceId);
  if (error) throw altaDbFailure(error, "No se pudo completar el alta del complejo");
  const rows = (data ?? []).map((row) => ({
    round_reached: row.round_reached,
    points: chosen.get(row.round_reached as string) ?? row.points,
    display_order: row.display_order,
    club_id: clubId,
  }));
  if (rows.length === 0) return;
  const { error: insertError } = await service.from("tournament_ranking_point_rules").insert(rows);
  if (insertError) throw altaDbFailure(insertError, "No se pudo completar el alta del complejo");
}

async function insertCourts(service: SupabaseClient, clubId: number, adminId: string, courts: string[]) {
  const { error } = await service.from("courts").insert(
    courts.map((name) => ({
      name,
      is_active: true,
      user_uid: adminId,
      club_id: clubId,
    }))
  );
  if (error) throw altaDbFailure(error, "No se pudo completar el alta del complejo");
}

async function insertPayments(service: SupabaseClient, clubId: number, adminId: string, input: ClubAltaInput) {
  const rows = PAYMENT_LISTS.flatMap(([key, scope]) =>
    input.payments[key].map((name) => ({
      name,
      scope,
      is_active: true,
      consumes_slot_credit: scope === "COURT" && /qr/i.test(name),
      user_uid: adminId,
      club_id: clubId,
    }))
  );
  if (rows.length === 0) return;
  const { error } = await service.from("payment_methods").insert(rows);
  if (error) {
    if (/payment_scope|invalid input value for enum/i.test(error.message)) {
      throw new ClubAltaError("Falta aplicar scripts/add-club-alta.sql en la base.", 503);
    }
    if (error.code === "23505" || /duplicate|unique/i.test(error.message)) {
      throw new ClubAltaError(
        "Un medio de pago está repetido. Para usar el mismo nombre en dos listas, corré scripts/add-club-alta.sql.",
        409
      );
    }
    throw altaDbFailure(error, "No se pudieron copiar los medios de pago");
  }
}
