export const dynamic = "force-dynamic";
import { publicFailureMessage } from "@/lib/api-error";

import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
import { requirePermission } from "@/lib/auth/require-permission";
import { isPermission, normalizeAccess, type PermissionGrant } from "@/lib/auth/permissions";
import { parseRoleWrite } from "@/lib/auth/role-edit";
import { ClubContextError, clubIdForUser } from "@/lib/clubs/actor-club";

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

function isUniqueViolation(error: { code?: string; message?: string }) {
  return error.code === "23505" || /duplicate|unique/i.test(error.message ?? "");
}

export async function GET() {
  try {
    const auth = await requirePermission("users.manage", "read");
    if (!auth.ok) return auth.response;

    const service = createServiceClient();
    const clubId = await clubIdForUser(service, auth.userId);
    const [rolesResult, assignmentsResult, actorResult] = await Promise.all([
      service
        .from("roles")
        .select("id, name, is_system, description, role_permissions(permission, access)")
        .eq("club_id", clubId)
        .order("id"),
      service.from("user_roles").select("user_id, role_id").eq("club_id", clubId),
      service.from("user_roles").select("role_id").eq("user_id", auth.userId).maybeSingle(),
    ]);

    if (rolesResult.error) return NextResponse.json({ error: publicFailureMessage(rolesResult.error) }, { status: 500 });
    if (assignmentsResult.error) {
      return NextResponse.json({ error: publicFailureMessage(assignmentsResult.error) }, { status: 500 });
    }
    if (actorResult.error) return NextResponse.json({ error: publicFailureMessage(actorResult.error) }, { status: 500 });

    const counts = new Map<number, number>();
    for (const row of assignmentsResult.data ?? []) {
      const roleId = row.role_id as number;
      counts.set(roleId, (counts.get(roleId) ?? 0) + 1);
    }

    const roles = ((rolesResult.data ?? []) as unknown as RoleRow[]).map((role) => ({
      id: role.id,
      name: role.name,
      is_system: role.is_system,
      description: role.description,
      user_count: counts.get(role.id) ?? 0,
      permissions: grantsOf(role.role_permissions),
    }));

    return NextResponse.json({
      actorRoleId: (actorResult.data?.role_id as number | undefined) ?? null,
      roles,
    });
  } catch (error) {
    if (error instanceof ClubContextError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("GET /api/roles error:", error);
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

    const parsed = parseRoleWrite(await request.json().catch(() => null), { partial: false });
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

    const service = createServiceClient();
    const clubId = await clubIdForUser(service, auth.userId);
    const { data: created, error } = await service
      .from("roles")
      .insert({ name: parsed.value.name, is_system: false, club_id: clubId })
      .select("id, name, is_system")
      .single();

    if (error) {
      const status = isUniqueViolation(error) ? 409 : 500;
      return NextResponse.json(
        { error: status === 409 ? "Ya existe un rol con ese nombre" : publicFailureMessage(error) },
        { status }
      );
    }

    const permissions = parsed.value.permissions ?? [];
    if (permissions.length > 0) {
      const { error: permError } = await service.from("role_permissions").insert(
        permissions.map((grant) => ({
          role_id: created.id,
          permission: grant.permission,
          access: grant.access,
        }))
      );
      if (permError) {
        await service.from("roles").delete().eq("id", created.id);
        return NextResponse.json({ error: publicFailureMessage(permError) }, { status: 500 });
      }
    }

    return NextResponse.json({ ...created, permissions }, { status: 201 });
  } catch (error) {
    if (error instanceof ClubContextError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("POST /api/roles error:", error);
    return NextResponse.json(
      { error: publicFailureMessage(error) },
      { status: 500 }
    );
  }
}
