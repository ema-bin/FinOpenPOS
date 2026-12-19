export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
import { processFlowEndpointRequest } from "@/lib/whatsapp-cloud/flows/endpoint";

/**
 * Endpoint de intercambio de datos de WhatsApp Flows.
 * Público: Meta firma y cifra el POST. No usa sesión de usuario.
 */
export async function POST(request: Request) {
  const rawBody = await request.text();
  try {
    const result = await processFlowEndpointRequest(createServiceClient(), {
      rawBody,
      signature: request.headers.get("x-hub-signature-256"),
    });
    return new NextResponse(result.body, {
      status: result.status,
      headers: { "Content-Type": result.contentType },
    });
  } catch (error) {
    console.error("[whatsapp-flows] error en el endpoint", error);
    return new NextResponse("", { status: 500 });
  }
}
