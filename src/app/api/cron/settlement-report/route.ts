export const dynamic = "force-dynamic";
import { publicFailureMessage } from "@/lib/api-error";

import { NextResponse } from "next/server";
import { loadClubSchedule } from "@/lib/clubs/load-club";
import { createServiceClient } from "@/lib/supabase/service";
import { isAuthorizedCronRequest } from "@/lib/run-daily-sales-closure";
import { requestClubSettlementReports, type SettlementRequestResult } from "@/lib/finance/request-settlements";

/**
 * Una vez por día, 06:00 UTC (03:00 en Argentina).
 * Pide a Mercado Pago el reporte del día anterior y del día en curso.
 * Si la tarea corre más tarde, el pedido se hace igual.
 * La bajada del archivo corre en settlement-import, a las 09:00.
 */
function logSettlementRequest(clubId: number, reports: SettlementRequestResult[]) {
  if (reports.length === 0) {
    console.info(`[cron/settlement-report] club=${clubId} no llama a Mercado Pago: ningún medio de cancha con token`);
    return;
  }
  for (const report of reports) {
    if (report.error) {
      console.info(`[cron/settlement-report] club=${clubId} medio=${report.paymentMethodId} no se pudo pedir el reporte: ${report.error}`);
      continue;
    }
    console.info(
      `[cron/settlement-report] club=${clubId} medio=${report.paymentMethodId} llamó a Mercado Pago: pidió ${report.from}..${report.to} id=${report.id ?? "-"} estado=${report.status ?? "-"} archivo=${report.fileName ?? "todavía no"}`,
    );
  }
}

export async function GET(request: Request) {
  try {
    if (!isAuthorizedCronRequest(request)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const supabase = createServiceClient();
    const now = new Date();
    const { data: clubs, error } = await supabase.from("clubs").select("id").eq("is_active", true).order("id");
    if (error) throw new Error(error.message);

    const results = [];
    for (const row of clubs ?? []) {
      const club = await loadClubSchedule(supabase, row.id);
      try {
        const reports = await requestClubSettlementReports(supabase, club.id, club.timezone, now);
        results.push({ clubId: club.id, reports });
        logSettlementRequest(club.id, reports);
      } catch (requestError) {
        const message = requestError instanceof Error ? requestError.message : "No se pudo pedir el reporte.";
        results.push({ clubId: club.id, error: message });
        console.info(`[cron/settlement-report] club=${club.id} no se pudo pedir el reporte: ${message}`);
      }
    }

    console.info(`[cron/settlement-report] clubs=${results.length}`);
    return NextResponse.json({ ok: true, clubs: results });
  } catch (error) {
    console.error("GET /api/cron/settlement-report error:", error);
    return NextResponse.json(
      { error: publicFailureMessage(error) },
      { status: 500 },
    );
  }
}
