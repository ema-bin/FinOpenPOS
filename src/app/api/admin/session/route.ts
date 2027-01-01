export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { FULL_ACCESS } from "@/lib/auth/permissions";
import { loadRolePermissions } from "@/lib/auth/load-role-permissions";
import { decodeJwtPayload, permissionsFromClaims } from "@/lib/auth/session-permissions";
import { platformScopeFromClaims } from "@/lib/clubs/session-club";

function displayName(user: {
  email?: string | null;
  user_metadata?: Record<string, unknown>;
}): string {
  const meta = user.user_metadata ?? {};
  const fullName = typeof meta.full_name === "string" ? meta.full_name : null;
  const name = typeof meta.name === "string" ? meta.name : null;
  return fullName || name || user.email?.split("@")[0] || user.email || "Usuario";
}

export async function GET() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const {
    data: { session },
  } = await supabase.auth.getSession();
  const claims = session ? decodeJwtPayload(session.access_token) : null;
  let access = permissionsFromClaims(claims);
  if (access === null) {
    access = await loadRolePermissions(supabase, user.id);
    if (access === null) access = FULL_ACCESS;
  }

  return NextResponse.json({
    displayName: displayName(user),
    access: access ?? FULL_ACCESS,
    platformScope: platformScopeFromClaims(claims),
  });
}
