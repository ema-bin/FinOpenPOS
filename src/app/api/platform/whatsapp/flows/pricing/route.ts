export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
import { requirePlatformMember } from "@/lib/clubs/platform";
import { platformFailure } from "@/app/api/platform/failure";
import { findWhatsAppAccountByPhoneNumberId } from "@/lib/whatsapp-cloud/accounts";
import { whatsappAccessToken, whatsappCentralPhoneNumberId } from "@/lib/whatsapp-cloud/config";
import { graphRequest } from "@/lib/whatsapp-cloud/graph";

/** Consulta pricing_analytics de Meta. No interpreta costos ni tarifas. */
export async function GET(request: Request) {
  try {
    await requirePlatformMember();
    const phoneNumberId = whatsappCentralPhoneNumberId();
    const accessToken = whatsappAccessToken();
    if (!phoneNumberId || !accessToken) {
      return NextResponse.json({ error: "Falta la configuración del número central" }, { status: 400 });
    }

    const account = await findWhatsAppAccountByPhoneNumberId(createServiceClient(), phoneNumberId);
    const wabaId = account?.waba_id?.trim();
    if (!wabaId) {
      return NextResponse.json({ error: "No hay WABA ID para el número central" }, { status: 400 });
    }

    const query = new URL(request.url).searchParams;
    const start = query.get("start");
    const end = query.get("end");
    if (!start || !end) {
      return NextResponse.json({ error: "Indicá start y end en UNIX" }, { status: 400 });
    }

    const granularity = query.get("granularity") ?? "DAILY";
    const fields = [
      `pricing_analytics.start(${start}).end(${end}).granularity(${granularity})`,
      ".metric_types(VOLUME,COST)",
      ".dimensions(PRICING_CATEGORY,PRICING_TYPE,PHONE,COUNTRY)",
    ].join("");
    const result = await graphRequest<unknown>({
      path: encodeURIComponent(wabaId),
      accessToken,
      searchParams: { fields },
    });

    if (!result.ok) {
      return NextResponse.json(
        { error: result.error, code: result.code, httpStatus: result.httpStatus },
        { status: result.httpStatus || 502 }
      );
    }
    return NextResponse.json({ wabaId, analytics: result.data });
  } catch (error) {
    return platformFailure(error);
  }
}
