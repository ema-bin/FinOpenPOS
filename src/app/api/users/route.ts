export const dynamic = "force-dynamic";
import { publicFailureMessage } from "@/lib/api-error";

import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
import { requirePermission } from "@/lib/auth/require-permission";
import { isPermission, normalizeAccess, type PermissionGrant } from "@/lib/auth/permissions";
import { parseCreateUserInput } from "@/lib/auth/create-user-input";
import { ClubContextError, clubIdForUser } from "@/lib/clubs/actor-club";
import { actorCanManageSystemAccounts } from "@/lib/auth/club-users";
import { assertWithinPlan, planLimitResponse } from "@/lib/clubs/plan-limits";

type RoleRow = {
  id: number;
  name: string;
  is_system: boolean;
  description: string | null;
  role_permissions: { permission: string; access?: string | null }[] | null;
};

function grantsOf(rows: { permission: string; access?: string | null }[] | null): PermissionGrant[] {
  const grants: PermissionGrant[] = [];
  for (const row of rows ?? []) {
    if (!isPermission(row.permission)) continue;
    grants.push({ permission: row.permission, access: normalizeAccess(row.permission, row.access) });
  }
  return grants;
}

/** GoTrue devuelve banned_until; esta versión de los tipos de Auth no lo declara. */
function isAuthUserActive(user: object): boolean {
  const bannedUntil = (user as { banned_until?: string | null }).banned_until;
  if (!bannedUntil) return true;
  const until = new Date(bannedUntil).getTime();
  return Number.isNaN(until) || until <= Date.now();
}

export async function GET() {
  try {
    const auth = await requirePermission("users.manage", "read");
    if (!auth.ok) return auth.response;

    const service = createServiceClient();
    const clubId = await clubIdForUser(service, auth.userId);
    const [rolesResult, assignmentsResult] = await Promise.all([
      service
        .from("roles")
        .select("id, name, is_system, description, role_permissions(permission, access)")
        .eq("club_id", clubId)
        .order("id"),
      service.from("user_roles").select("user_id, role_id").eq("club_id", clubId),
    ]);

    if (rolesResult.error) {
      return NextResponse.json({ error: publicFailureMessage(rolesResult.error) }, { status: 500 });
    }
    if (assignmentsResult.error) {
      return NextResponse.json({ error: publicFailureMessage(assignmentsResult.error) }, { status: 500 });
    }

    const roleByUser = new Map(
      (assignmentsResult.data ?? []).map((row) => [row.user_id as string, row.role_id as number])
    );

    // Solo las cuentas del complejo: listUsers traería las de todos, jugadores incluidos.
    const accounts = await Promise.all(
      Array.from(roleByUser.keys()).map((userId) => service.auth.admin.getUserById(userId))
    );
    const failed = accounts.find((result) => result.error && result.error.status !== 404);
    if (failed?.error) {
      return NextResponse.json({ error: publicFailureMessage(failed.error) }, { status: 500 });
    }

    const users = accounts
      .flatMap((result) => (result.data.user ? [result.data.user] : []))
      .map((user) => ({
        id: user.id,
        email: user.email ?? "",
        name:
          (user.user_metadata?.full_name as string | undefined) ||
          (user.user_metadata?.name as string | undefined) ||
          "",
        role_id: roleByUser.get(user.id) ?? null,
        active: isAuthUserActive(user),
      }))
      .sort((a, b) => a.email.localeCompare(b.email, "es"));

    const roles = ((rolesResult.data ?? []) as unknown as RoleRow[]).map((role) => ({
      id: role.id,
      name: role.name,
      is_system: role.is_system,
      description: role.description,
      permissions: grantsOf(role.role_permissions),
    }));

    return NextResponse.json({ currentUserId: auth.userId, users, roles });
  } catch (error) {
    if (error instanceof ClubContextError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("GET /api/users error:", error);
    return NextResponse.json(
      { error: publicFailureMessage(error) },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requirePermission("users.manage");
    if (!auth.ok) return auth.response;

    const parsed = parseCreateUserInput(await request.json().catch(() => null));
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }
    const { email, password, name, roleId } = parsed.value;

    const service = createServiceClient();
    const clubId = await clubIdForUser(service, auth.userId);
    await assertWithinPlan(service, clubId, "users", 1);
    const { data: role, error: roleError } = await service
      .from("roles")
      .select("id, is_system")
      .eq("id", roleId)
      .eq("club_id", clubId)
      .maybeSingle();

    if (roleError) {
      return NextResponse.json({ error: publicFailureMessage(roleError) }, { status: 500 });
    }
    if (!role) {
      return NextResponse.json({ error: "El rol no existe" }, { status: 404 });
    }

    // Crear una cuenta con el rol Admin: solo un Admin de sistema (o la plataforma).
    if (
      role.is_system &&
      !(await actorCanManageSystemAccounts(service, auth.userId, clubId))
    ) {
      return NextResponse.json(
        { error: "Solo un administrador del sistema puede asignar el rol Admin." },
        { status: 403 }
      );
    }

    const { data: created, error: createError } = await service.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: name ? { full_name: name } : {},
    });

    if (createError || !created.user) {
      const message = createError?.message ?? "No se pudo crear el usuario";
      const status = /already been registered|already exists/i.test(message) ? 409 : 400;
      return NextResponse.json(
        {
          error: status === 409 ? "Ya existe un usuario con ese email" : message,
        },
        { status }
      );
    }

    const { error: assignError } = await service.from("user_roles").insert({
      user_id: created.user.id,
      role_id: roleId,
      club_id: clubId,
      assigned_by: auth.userId,
    });

    if (assignError) {
      await service.auth.admin.deleteUser(created.user.id);
      return NextResponse.json({ error: publicFailureMessage(assignError) }, { status: 500 });
    }

    return NextResponse.json(
      { id: created.user.id, email, roleId },
      { status: 201 }
    );
  } catch (error) {
    const limited = planLimitResponse(error);
    if (limited) return limited;
    if (error instanceof ClubContextError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("POST /api/users error:", error);
    return NextResponse.json(
      { error: publicFailureMessage(error) },
      { status: 500 }
    );
  }
}
