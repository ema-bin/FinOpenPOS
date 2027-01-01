export const dynamic = "force-dynamic";
import { publicFailureMessage } from "@/lib/api-error";

import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
import { requirePermission } from "@/lib/auth/require-permission";
import { ClubContextError } from "@/lib/clubs/actor-club";
import { actorCanManageSystemAccounts, requireClubUser } from "@/lib/auth/club-users";
import { validateRoleChange } from "@/lib/auth/assign-user-role";

type RouteParams = { params: { id: string } };

type RoleRow = {
  id: number;
  is_system: boolean;
  role_permissions: { permission: string; access?: string | null }[] | null;
};

export async function PATCH(request: Request, { params }: RouteParams) {
  try {
    const auth = await requirePermission("users.manage");
    if (!auth.ok) return auth.response;

    const targetId = params.id;
    const body = (await request.json().catch(() => null)) as { roleId?: unknown } | null;
    const roleId = Number(body?.roleId);
    if (!Number.isInteger(roleId) || roleId <= 0) {
      return NextResponse.json({ error: "roleId inválido" }, { status: 400 });
    }

    const service = createServiceClient();
    const target = await requireClubUser(service, auth.userId, targetId);
    if (!target.ok) return target.response;
    const { clubId } = target;
    const [rolesResult, assignmentsResult] = await Promise.all([
      service.from("roles").select("id, is_system, role_permissions(permission, access)").eq("club_id", clubId),
      service.from("user_roles").select("user_id, role_id").eq("club_id", clubId),
    ]);

    if (rolesResult.error) {
      return NextResponse.json({ error: publicFailureMessage(rolesResult.error) }, { status: 500 });
    }
    if (assignmentsResult.error) {
      return NextResponse.json({ error: publicFailureMessage(assignmentsResult.error) }, { status: 500 });
    }

    const roles = (rolesResult.data ?? []) as unknown as RoleRow[];
    const nextRole = roles.find((role) => role.id === roleId);
    if (!nextRole) {
      return NextResponse.json({ error: "El rol no existe" }, { status: 404 });
    }

    const assignments = assignmentsResult.data ?? [];
    const systemRoleIds = new Set(roles.filter((role) => role.is_system).map((role) => role.id));
    const currentRoleId =
      assignments.find((row) => row.user_id === targetId)?.role_id ?? null;

    // Asignar el rol Admin o tocar una cuenta que lo tiene: solo otro Admin de sistema.
    const involvesSystemRole =
      nextRole.is_system || (currentRoleId != null && systemRoleIds.has(currentRoleId));
    if (
      involvesSystemRole &&
      !(await actorCanManageSystemAccounts(service, auth.userId, clubId))
    ) {
      return NextResponse.json(
        { error: "Solo un administrador del sistema puede asignar el rol Admin o modificar esta cuenta." },
        { status: 403 }
      );
    }

    const decision = validateRoleChange({
      actorId: auth.userId,
      targetId,
      currentIsSystem: currentRoleId != null && systemRoleIds.has(currentRoleId),
      systemAdminCount: assignments.filter((row) => systemRoleIds.has(row.role_id)).length,
      nextIsSystem: nextRole.is_system,
      nextPermissions: (nextRole.role_permissions ?? [])
        .filter((grant) => grant.access !== "read")
        .map((grant) => grant.permission),
    });
    if (!decision.ok) {
      return NextResponse.json({ error: decision.error }, { status: 400 });
    }

    const { error } = await service.from("user_roles").upsert(
      {
        user_id: targetId,
        role_id: roleId,
        club_id: clubId,
        assigned_by: auth.userId,
        assigned_at: new Date().toISOString(),
      },
      { onConflict: "user_id" }
    );

    if (error) {
      return NextResponse.json({ error: publicFailureMessage(error) }, { status: 500 });
    }

    return NextResponse.json({ userId: targetId, roleId });
  } catch (error) {
    if (error instanceof ClubContextError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("PATCH /api/users/[id] error:", error);
    return NextResponse.json(
      { error: publicFailureMessage(error) },
      { status: 500 }
    );
  }
}
