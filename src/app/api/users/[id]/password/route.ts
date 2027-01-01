export const dynamic = "force-dynamic";
import { publicFailureMessage } from "@/lib/api-error";

import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
import { requirePermission } from "@/lib/auth/require-permission";
import { ClubContextError } from "@/lib/clubs/actor-club";
import {
  actorCanManageSystemAccounts,
  requireClubUser,
  userHasSystemRole,
} from "@/lib/auth/club-users";
import { parseTemporaryPassword } from "@/lib/auth/create-user-input";

type RouteParams = { params: { id: string } };

export async function POST(request: Request, { params }: RouteParams) {
  try {
    const auth = await requirePermission("users.manage");
    if (!auth.ok) return auth.response;

    const parsed = parseTemporaryPassword(
      ((await request.json().catch(() => null)) as { password?: unknown } | null)?.password
    );
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const service = createServiceClient();
    const target = await requireClubUser(service, auth.userId, params.id);
    if (!target.ok) return target.response;

    // Resetear la contraseña de una cuenta Admin: solo otro Admin de sistema.
    if (
      (await userHasSystemRole(service, params.id, target.clubId)) &&
      !(await actorCanManageSystemAccounts(service, auth.userId, target.clubId))
    ) {
      return NextResponse.json(
        { error: "Solo un administrador del sistema puede modificar esta cuenta." },
        { status: 403 }
      );
    }

    const { error } = await service.auth.admin.updateUserById(params.id, {
      password: parsed.password,
    });

    if (error) {
      const status = /not found/i.test(error.message) ? 404 : 400;
      return NextResponse.json({ error: error.message }, { status });
    }

    return NextResponse.json({ userId: params.id });
  } catch (error) {
    if (error instanceof ClubContextError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("POST /api/users/[id]/password error:", error);
    return NextResponse.json(
      { error: publicFailureMessage(error) },
      { status: 500 }
    );
  }
}
