export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
import { requirePlatformMember } from "@/lib/clubs/platform";
import { platformFailure } from "@/app/api/platform/failure";
import { getConversationDetail } from "@/lib/whatsapp-cloud/conversation/admin";

export async function GET(_request: Request, { params }: { params: { contactId: string } }) {
  try {
    await requirePlatformMember();
    const contactId = Number(params.contactId);
    if (!Number.isInteger(contactId) || contactId <= 0) {
      return NextResponse.json({ error: "Contacto inválido" }, { status: 400 });
    }
    const detail = await getConversationDetail(createServiceClient(), contactId);
    if (!detail) return NextResponse.json({ error: "No se encontró el contacto" }, { status: 404 });
    return NextResponse.json({ conversation: detail });
  } catch (error) {
    return platformFailure(error);
  }
}
