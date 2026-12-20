export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { requirePlatformWhatsAppAccess } from "@/lib/whatsapp-cloud/platform-access";
import { loadWhatsAppUsage } from "@/lib/whatsapp-cloud/usage";

/** Consumo de la cuota gratis de WhatsApp del número central. */
export async function GET() {
  const auth = await requirePlatformWhatsAppAccess();
  if (!auth.ok) return auth.response;

  const wabaId = auth.account.waba_id?.trim();
  if (!wabaId) {
    return NextResponse.json({ error: "No hay WABA ID para el número central" }, { status: 400 });
  }

  try {
    const usage = await loadWhatsAppUsage({
      wabaId,
      phoneNumberId: auth.account.phone_number_id,
      displayPhoneNumber: auth.account.display_phone_number,
      accessToken: auth.accessToken,
    });
    return NextResponse.json({ usage });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "No se pudo leer el consumo de WhatsApp" },
      { status: 502 }
    );
  }
}
