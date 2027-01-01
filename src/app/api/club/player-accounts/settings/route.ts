export const dynamic = "force-dynamic";
import { publicFailureMessage } from "@/lib/api-error";

import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/require-permission";
import { ClubContextError, clubIdForUser } from "@/lib/clubs/actor-club";
import { createServiceClient } from "@/lib/supabase/service";
import { parseClubPlayerAccountSettingsInput } from "@/lib/player-accounts/flags";
import {
  loadClubPlayerAccountSettings,
  saveClubPlayerAccountSettings,
} from "@/lib/player-accounts/club-settings";
import { PlayerAccountError } from "@/lib/player-accounts/types";

function failure(error: unknown) {
  if (error instanceof ClubContextError || error instanceof PlayerAccountError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  return NextResponse.json(
    { error: publicFailureMessage(error) },
    { status: 500 },
  );
}

/** Configuración de cuentas y reservas online de la página pública del complejo. */
export async function GET() {
  try {
    const auth = await requirePermission("users.manage", "read");
    if (!auth.ok) return auth.response;
    const service = createServiceClient();
    const clubId = await clubIdForUser(service, auth.userId);
    return NextResponse.json({ settings: await loadClubPlayerAccountSettings(clubId) });
  } catch (error) {
    return failure(error);
  }
}

export async function PUT(request: Request) {
  try {
    const auth = await requirePermission("users.manage");
    if (!auth.ok) return auth.response;
    const parsed = parseClubPlayerAccountSettingsInput(await request.json().catch(() => null));
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const service = createServiceClient();
    const clubId = await clubIdForUser(service, auth.userId);
    return NextResponse.json({ settings: await saveClubPlayerAccountSettings(clubId, parsed.value) });
  } catch (error) {
    return failure(error);
  }
}
