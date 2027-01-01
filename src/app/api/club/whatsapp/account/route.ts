export const dynamic = "force-dynamic";
import { publicFailureMessage } from "@/lib/api-error";
export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { toPublicWhatsAppAccount } from "@/lib/whatsapp-cloud/accounts";
import {
  findCentralWhatsAppAccount,
  requirePlatformWhatsAppAdmin,
} from "@/lib/whatsapp-cloud/platform-access";

/** GET: estado del número central. Solo plataforma; los complejos no ven estos datos. */
export async function GET() {
  const auth = await requirePlatformWhatsAppAdmin();
  if (!auth.ok) return auth.response;

  try {
    const account = await findCentralWhatsAppAccount();
    if (!account) return NextResponse.json({ account: null });
    return NextResponse.json({ account: toPublicWhatsAppAccount(account) });
  } catch (error) {
    return NextResponse.json(
      { error: publicFailureMessage(error) },
      { status: 500 }
    );
  }
}
