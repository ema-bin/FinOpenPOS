export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
import { requirePlatformMember } from "@/lib/clubs/platform";
import { platformFailure } from "@/app/api/platform/failure";
import { resetConversationContext } from "@/lib/whatsapp-cloud/conversation/supabase-store";

/** Reinicia el contexto temporal. No borra el contacto, sus preferencias ni el historial. */
export async function POST(_request: Request, { params }: { params: { contactId: string } }) {
  try {
    await requirePlatformMember();
    const contactId = Number(params.contactId);
    if (!Number.isInteger(contactId) || contactId <= 0) {
      return NextResponse.json({ error: "Contacto inválido" }, { status: 400 });
    }
    await resetConversationContext(createServiceClient(), contactId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return platformFailure(error);
  }
}
