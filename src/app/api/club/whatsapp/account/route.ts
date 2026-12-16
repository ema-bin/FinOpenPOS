export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/require-permission";
import { ClubContextError, clubIdForUser } from "@/lib/clubs/actor-club";
import { createServiceClient } from "@/lib/supabase/service";
import {
  findWhatsAppAccountForClub,
  toPublicWhatsAppAccount,
} from "@/lib/whatsapp-cloud/accounts";

/** GET: estado de la integración WhatsApp del complejo (sin secretos). */
export async function GET() {
  const auth = await requirePermission("whatsapp.manage", "read");
  if (!auth.ok) return auth.response;

  const supabase = createServiceClient();
  let clubId: number;
  try {
    clubId = await clubIdForUser(supabase, auth.userId);
  } catch (error) {
    if (error instanceof ClubContextError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }

  try {
    const account = await findWhatsAppAccountForClub(supabase, clubId);
    if (!account) {
      return NextResponse.json({ account: null });
    }
    return NextResponse.json({ account: toPublicWhatsAppAccount(account) });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "No se pudo cargar WhatsApp" },
      { status: 500 }
    );
  }
}
