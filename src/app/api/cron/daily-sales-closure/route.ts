export const dynamic = "force-dynamic";
import { publicFailureMessage } from "@/lib/api-error";

import { NextResponse } from "next/server";
import { DAILY_JOB_HOUR, previousBusinessDate, zonedParts } from "@/lib/clubs/schedule";
import { businessClockOf, loadClubSchedule } from "@/lib/clubs/load-club";
import { createServiceClient } from "@/lib/supabase/service";
import {
  getDailySalesClosureCronActorUid,
  isAuthorizedCronRequest,
  runDailySalesClosure,
} from "@/lib/run-daily-sales-closure";
import { runCourtReservations } from "@/lib/run-court-reservations";
import { markExpiredAssignments } from "@/lib/clubs/effective-plan";

/**
 * Una vez por día, 09:00 UTC (06:00 en Argentina).
 * Cada club cierra la caja a las 06:00 si Ventas está activo.
 * La bajada de liquidaciones corre en settlement-import, a las 09:00.
 * Los sábados también arma los turnos de la semana siguiente.
 */

export async function GET(request: Request) {
  try {
    if (!isAuthorizedCronRequest(request)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const supabase = createServiceClient();
    const now = new Date();
    try {
      const marked = await markExpiredAssignments(supabase, now);
      if (marked > 0) console.info(`[cron/daily-sales-closure] solo lectura=${marked}`);
    } catch (expiryError) {
      console.error("[cron/daily-sales-closure] no se pudo evaluar el vencimiento", expiryError);
    }
    const actor = getDailySalesClosureCronActorUid();
    const { data: clubs, error } = await supabase.from("clubs").select("id").eq("is_active", true).order("id");
    if (error) throw new Error(error.message);

    const results = [];
    for (const row of clubs ?? []) {
      const club = await loadClubSchedule(supabase, row.id);
      const local = zonedParts(now, club.timezone);
      if (!club.moduleBuffet || !club.autoDailyClosure) {
        results.push({ clubId: club.id, skipped: "module" });
        continue;
      }
      if (local.hour !== DAILY_JOB_HOUR) {
        console.info(`[cron/daily-sales-closure] club=${club.id} no cierra la caja: son las ${local.hour}`);
        results.push({ clubId: club.id, skipped: "hour" });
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
      { error: publicFailureMessage(err) },
      { status: 500 }
    );
  }
}
