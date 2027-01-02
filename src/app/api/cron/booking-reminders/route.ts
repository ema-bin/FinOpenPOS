export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { isAuthorizedCronRequest } from "@/lib/run-daily-sales-closure";
import { runBookingReminders } from "@/lib/push/booking-events";
import { vapidConfigured } from "@/lib/push/vapid";

/** Cada hora: avisa turnos que empiezan en aproximadamente 2 horas. */
export async function GET(request: Request) {
  try {
    if (!isAuthorizedCronRequest(request)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!vapidConfigured()) {
      return NextResponse.json({ ok: true, skipped: "vapid" });
    }
    const result = await runBookingReminders();
    console.info("[cron/booking-reminders]", result);
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    console.error("GET /api/cron/booking-reminders error:", error);
    return NextResponse.json({ error: "No se pudieron enviar los recordatorios." }, { status: 500 });
  }
}
