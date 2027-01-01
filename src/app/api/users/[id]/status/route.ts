export const dynamic = "force-dynamic";
import { publicFailureMessage } from "@/lib/api-error";

import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
import { requirePermission } from "@/lib/auth/require-permission";
import { ClubContextError } from "@/lib/clubs/actor-club";
import { actorCanManageSystemAccounts, requireClubUser } from "@/lib/auth/club-users";
import { validateUserActiveChange } from "@/lib/auth/role-edit";

type RouteParams = { params: { id: string } };

/** Ban largo: Supabase no tiene "desactivar para siempre"; un siglo equivale a eso. */
const BANNED = "876000h";

export async function POST(request: Request, { params }: RouteParams) {
  try {
    const auth = await requirePermission("users.manage");
    if (!auth.ok) return auth.response;

    const body = (await request.json().catch(() => null)) as { active?: unknown } | null;
    if (typeof body?.active !== "boolean") {
      return NextResponse.json({ error: "active debe ser true o false" }, { status: 400 });
    }

    const service = createServiceClient();
    const target = await requireClubUser(service, auth.userId, params.id);
    if (!target.ok) return target.response;
    const { clubId } = target;
    const [rolesResult, assignmentsResult] = await Promise.all([
      service.from("roles").select("id, is_system").eq("club_id", clubId),
      service.from("user_roles").select("user_id, role_id").eq("club_id", clubId),
    ]);
    if (rolesResult.error) return NextResponse.json({ error: publicFailureMessage(rolesResult.error) }, { status: 500 });
    if (assignmentsResult.error) {
      return NextResponse.json({ error: publicFailureMessage(assignmentsResult.error) }, { status: 500 });
    }

    const systemRoleIds = new Set(
      (rolesResult.data ?? []).filter((role) => role.is_system).map((role) => role.id as number)
    );
    const assignments = assignmentsResult.data ?? [];
    const currentRoleId = assignments.find((row) => row.user_id === params.id)?.role_id ?? null;
    const targetIsSystem = currentRoleId != null && systemRoleIds.has(currentRoleId as number);

    // Tocar una cuenta Admin: solo otro Admin de sistema (o la plataforma).
    if (
      targetIsSystem &&
      !(await actorCanManageSystemAccounts(service, auth.userId, clubId))
    ) {
      return NextResponse.json(
        { error: "Solo un administrador del sistema puede modificar esta cuenta." },
        { status: 403 }
      );
    }

    const decision = validateUserActiveChange({
      actorId: auth.userId,
      targetId: params.id,
      active: body.active,
      targetIsSystem,
      systemAdminCount: assignments.filter((row) => systemRoleIds.has(row.role_id as number)).length,
    });
    if (!decision.ok) return NextResponse.json({ error: decision.error }, { status: 400 });

    const { error } = await service.auth.admin.updateUserById(params.id, {
      ban_duration: body.active ? "none" : BANNED,
    });
    if (error) {
      const status = /not found/i.test(error.message) ? 404 : 400;
      return NextResponse.json({ error: error.message }, { status });
    }

    return NextResponse.json({ userId: params.id, active: body.active });
  } catch (error) {
    if (error instanceof ClubContextError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("POST /api/users/[id]/status error:", error);
    return NextResponse.json(
      { error: publicFailureMessage(error) },
      { status: 500 }
    );
  }
}
