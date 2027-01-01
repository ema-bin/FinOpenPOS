export const dynamic = "force-dynamic";
import { publicFailureMessage } from "@/lib/api-error";

import { NextResponse } from "next/server";
import { loadClubSchedule } from "@/lib/clubs/load-club";
import { createServiceClient } from "@/lib/supabase/service";
import { getDailySalesClosureCronActorUid, isAuthorizedCronRequest } from "@/lib/run-daily-sales-closure";
import { importClubSettlements, type SettlementImportCount } from "@/lib/finance/import-settlements";

/**
 * Una vez por día, 12:00 UTC (09:00 en Argentina).
 * Baja las liquidaciones que Mercado Pago ya procesó. No cierra la caja.
 * El pedido del reporte corre a las 03:00.
 */
function logSettlementDownload(clubId: number, settlements: SettlementImportCount[]) {
  if (settlements.length === 0) {
    console.info(`[cron/settlement-import] club=${clubId} no llama a Mercado Pago: ningún medio de cancha con token`);
    return;
  }
  for (const row of settlements) {
    if (row.error) {
      console.info(`[cron/settlement-import] club=${clubId} medio=${row.paymentMethodId} no se pudieron bajar las liquidaciones: ${row.error}`);
      continue;
    }
    console.info(
      `[cron/settlement-import] club=${clubId} medio=${row.paymentMethodId} llamó a Mercado Pago: ${row.importedFiles} archivos nuevos, ${row.insertedRows} filas nuevas, ${row.alreadyFiles} ya estaban, ${row.skippedFiles} omitidos`,
    );
  }
}

export async function GET(request: Request) {
  try {
    if (!isAuthorizedCronRequest(request)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const supabase = createServiceClient();
    const actor = getDailySalesClosureCronActorUid();
    const { data: clubs, error } = await supabase.from("clubs").select("id").eq("is_active", true).order("id");
    if (error) throw new Error(error.message);

    const results = [];
    for (const row of clubs ?? []) {
      const club = await loadClubSchedule(supabase, row.id);
      try {
        const settlements = await importClubSettlements(supabase, club.id, actor);
        results.push({ clubId: club.id, settlements });
        logSettlementDownload(club.id, settlements);
      } catch (importError) {
        const message = importError instanceof Error ? importError.message : "No se pudieron traer las liquidaciones.";
        results.push({
          clubId: club.id,
          settlements: [{
            paymentMethodId: 0,
            importedFiles: 0,
            insertedRows: 0,
            skippedRows: 0,
            skippedFiles: 0,
            alreadyFiles: 0,
            error: message,
          }],
        });
        console.info(`[cron/settlement-import] club=${club.id} no se pudieron bajar las liquidaciones: ${message}`);
      }
    }

    console.info(`[cron/settlement-import] clubs=${results.length}`);
    return NextResponse.json({ ok: true, clubs: results });
  } catch (error) {
    console.error("GET /api/cron/settlement-import error:", error);
    return NextResponse.json(
      { error: publicFailureMessage(error) },
      { status: 500 },
    );
  }
}
