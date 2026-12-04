export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { DAILY_JOB_HOUR, previousBusinessDate, zonedParts } from "@/lib/clubs/schedule";
import { businessClockOf, loadClubSchedule } from "@/lib/clubs/load-club";
import { createServiceClient } from "@/lib/supabase/service";
import {
  getDailySalesClosureCronActorUid,
  isAuthorizedCronRequest,
  runDailySalesClosure,
} from "@/lib/run-daily-sales-closure";
import { importClubSettlements, type SettlementImportCount } from "@/lib/finance/import-settlements";
import { runCourtReservations } from "@/lib/run-court-reservations";

/**
 * Una vez por día. Hoy, 14:30 UTC (11:30 en Argentina) para poder ver el log en vivo.
 * El horario habitual es 09:00 UTC (06:00). El corte del día de caja sigue en las 06:00.
 * Baja las liquidaciones de Mercado Pago que falten, aunque la tarea corra a otra hora.
 * Cada club cierra la caja a las 06:00 o a las 11 si Ventas está activo.
 * Los sábados también arma los turnos de la semana siguiente.
 */
const CLOSURE_HOURS = new Set([DAILY_JOB_HOUR, 11]);
function logSettlementDownload(clubId: number, settlements: SettlementImportCount[]) {
  if (settlements.length === 0) {
    console.info(`[cron/daily-sales-closure] club=${clubId} no llama a Mercado Pago: ningún medio de cancha con token`);
    return;
  }
  for (const row of settlements) {
    if (row.error) {
      console.info(`[cron/daily-sales-closure] club=${clubId} medio=${row.paymentMethodId} no se pudieron bajar las liquidaciones: ${row.error}`);
      continue;
    }
    console.info(
      `[cron/daily-sales-closure] club=${clubId} medio=${row.paymentMethodId} llamó a Mercado Pago: bajó ${row.importedFiles} archivos nuevos, ${row.insertedRows} filas, ${row.skippedFiles} omitidos`,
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
    const actor = getDailySalesClosureCronActorUid();
    const { data: clubs, error } = await supabase.from("clubs").select("id").eq("is_active", true).order("id");
    if (error) throw new Error(error.message);

    const results = [];
    for (const row of clubs ?? []) {
      const club = await loadClubSchedule(supabase, row.id);
      const local = zonedParts(now, club.timezone);
      let settlements: Awaited<ReturnType<typeof importClubSettlements>> = [];
      try {
        settlements = await importClubSettlements(supabase, club.id, actor);
        logSettlementDownload(club.id, settlements);
      } catch (importError) {
        const message = importError instanceof Error ? importError.message : "No se pudieron traer las liquidaciones.";
        settlements = [{
          paymentMethodId: 0,
          importedFiles: 0,
          insertedRows: 0,
          skippedRows: 0,
          skippedFiles: 0,
          error: message,
        }];
        console.info(`[cron/daily-sales-closure] club=${club.id} no se pudieron bajar las liquidaciones: ${message}`);
      }
      if (!club.moduleBuffet || !club.autoDailyClosure) {
        results.push({ clubId: club.id, skipped: "module", settlements });
        continue;
      }
      if (!CLOSURE_HOURS.has(local.hour)) {
        console.info(`[cron/daily-sales-closure] club=${club.id} no cierra la caja: son las ${local.hour}`);
        results.push({ clubId: club.id, skipped: "hour", settlements });
        continue;
      }
      const businessDate = previousBusinessDate(now, businessClockOf(club));
      console.info(`[cron/daily-sales-closure] club=${club.id} cierra la caja del ${businessDate}`);
      const { closure, replaced } = await runDailySalesClosure(supabase, {
        businessDate,
        actorUserUid: actor,
        clubId: club.id,
        clock: businessClockOf(club),
      });
      results.push({
        clubId: club.id,
        businessDate,
        replaced,
        revisionCount: closure.revision_count,
        totalSales: closure.total_sales,
        settlements,
      });
    }

    let reservations: Awaited<ReturnType<typeof runCourtReservations>> | { error: string };
    try {
      reservations = await runCourtReservations(supabase, now);
    } catch (reservationError) {
      reservations = {
        error: reservationError instanceof Error ? reservationError.message : "No se pudieron generar las reservas.",
      };
    }

    console.info(`[cron/daily-sales-closure] clubs=${results.length}`);

    return NextResponse.json({
      ok: true,
      clubs: results,
      reservations,
    });
  } catch (err) {
    console.error("GET /api/cron/daily-sales-closure error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Internal server error" },
      { status: 500 }
    );
  }
}
