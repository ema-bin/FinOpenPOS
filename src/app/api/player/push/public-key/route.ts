export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { vapidPublicKey, vapidConfigured } from "@/lib/push/vapid";

export async function GET() {
  if (!vapidConfigured()) {
    return NextResponse.json({ error: "Las notificaciones push todavía no están disponibles." }, { status: 503 });
  }
  return NextResponse.json({ publicKey: vapidPublicKey() });
}
