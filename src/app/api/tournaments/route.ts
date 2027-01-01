export const dynamic = 'force-dynamic'
import { publicFailureMessage } from "@/lib/api-error";
import { NextResponse } from "next/server";
import { createRepositories } from "@/lib/repository-factory";
import type { TournamentStatus } from "@/models/db/tournament";
import { assertRequestModule } from "@/lib/clubs/modules";
import { assertClubCanCreate, planLimitResponse } from "@/lib/clubs/plan-limits";
import { isAmericanoFormat, isMinitorneoFormat } from "@/lib/tournament-format";
import { suggestedMatchMinutes } from "@/lib/americano/estimate";
import { requireAmericanoSchedule } from "@/lib/americano/schedule";

const ALLOWED_STATUSES: TournamentStatus[] = [
  "draft",
  "schedule_review",
  "in_progress",
  "playoffs_ready",
  "finished",
  "cancelled",
];

export async function GET(request: Request) {
  const moduleDenied = await assertRequestModule();
  if (moduleDenied) return moduleDenied;
  try {
    const repos = await createRepositories();
    const statusParam = (request as any).nextUrl.searchParams.get("status");
    const requestedStatuses = statusParam
      ? Array.from(
          new Set(
            statusParam
              .split(",")
              .map((status: string) => status.trim())
              .filter((status: string) => ALLOWED_STATUSES.includes(status as TournamentStatus))
          )
        )
      : [];
    const statusesFilter =
      requestedStatuses.length > 0
        ? (requestedStatuses as TournamentStatus[])
        : undefined;

    const tournaments = await repos.tournaments.findAll(statusesFilter);
    return NextResponse.json(tournaments);
  } catch (error) {
    if (error instanceof Error && error.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error("GET /tournaments error:", error);
    return NextResponse.json(
      { error: publicFailureMessage(error) },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const moduleDenied = await assertRequestModule();
  if (moduleDenied) return moduleDenied;
  try {
    const repos = await createRepositories();
    const body = await request.json();
    const {
      name,
      description,
      category_id,
      is_puntuable,
      is_grand_prix,
      is_category_specific,
      is_suma_13_damas,
      format,
      start_date,
      end_date,
      has_super_tiebreak,
      match_duration,
      match_duration_quarters_onwards,
      registration_fee,
      group_slots,
      points_target,
      americano_rounds,
      transition_minutes,
      start_time,
      max_entries,
      americano_duration_custom,
      group_schedule_court_ids,
    } = body;

    if (!name || !name.trim()) {
      return NextResponse.json({ error: "Name is required" }, { status: 400 });
    }

    await assertClubCanCreate();

    // Convertir cadenas vacías a null para fechas opcionales
    const normalizeDate = (date: string | null | undefined): string | null => {
      if (!date || date.trim() === "") return null;
      return date;
    };

    const isMaster = format === "master";
    const isMinitorneo = isMinitorneoFormat(format);
    const isAmericano = isAmericanoFormat(format);
    const pointsTarget = Number(points_target) || 15;
    const americanoSchedule = isAmericano ? requireAmericanoSchedule(start_date, start_time) : null;
    if (americanoSchedule && !americanoSchedule.ok) {
      return NextResponse.json({ error: americanoSchedule.error }, { status: 400 });
    }
    const tournament = await repos.tournaments.create({
      name: name.trim(),
      description: description ?? null,
      category_id: category_id ?? null,
      is_puntuable: isMaster ? false : (is_puntuable ?? false),
      is_grand_prix: isMaster ? false : (is_puntuable ?? false) && (is_grand_prix ?? false),
      is_category_specific: is_category_specific ?? false,
      is_suma_13_damas: is_suma_13_damas ?? false,
      ...(format === "master" ? { format: "master" as const } : {}),
      ...(isMinitorneo ? { format: "minitorneo" as const } : {}),
      ...(isAmericano && americanoSchedule?.ok
        ? {
            format,
            points_target: pointsTarget,
            americano_rounds: americano_rounds == null || americano_rounds === "" ? null : Number(americano_rounds),
            transition_minutes: Number(transition_minutes) || 3,
            start_time: americanoSchedule.time,
            max_entries: max_entries == null || max_entries === "" ? null : Number(max_entries),
            americano_duration_custom: Boolean(americano_duration_custom),
            group_schedule_court_ids: Array.isArray(group_schedule_court_ids) ? group_schedule_court_ids : [],
          }
        : {}),
      start_date: isAmericano && americanoSchedule?.ok ? americanoSchedule.date : normalizeDate(start_date),
      end_date: isAmericano && americanoSchedule?.ok ? americanoSchedule.date : normalizeDate(end_date),
      has_super_tiebreak: isAmericano || isMinitorneo ? false : (has_super_tiebreak ?? false),
      match_duration: isAmericano ? (Number(match_duration) || suggestedMatchMinutes(pointsTarget)) : (match_duration ?? 60),
      match_duration_quarters_onwards:
        match_duration_quarters_onwards ?? match_duration ?? 60,
      registration_fee: typeof registration_fee === "number" ? registration_fee : Number(registration_fee) || 0,
    });

    if (!isAmericano && Array.isArray(group_slots) && group_slots.length > 0) {
      const durationMinutes = Math.max(15, Number(match_duration) || 60);

      const timeToMinutes = (timeStr: string, asEndOfDay = false): number => {
        const s = String(timeStr).trim();
        if (asEndOfDay && (s === "00:00" || s === "24:00" || s === "0:00")) return 24 * 60;
        const parts = s.split(":");
        const h = parseInt(parts[0], 10) || 0;
        const m = parts[1] ? parseInt(parts[1], 10) || 0 : 0;
        return h * 60 + m;
      };
      const minutesToTime = (total: number): string => {
        if (total >= 24 * 60) return "00:00";
        const h = Math.floor(total / 60);
        const m = total % 60;
        return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
      };

      const expanded: Array<{ slot_date: string; start_time: string; end_time: string }> = [];
      for (const block of group_slots) {
        if (
          !block ||
          typeof block.slot_date !== "string" ||
          typeof block.start_time !== "string" ||
          typeof block.end_time !== "string"
        )
          continue;
        const slotDate = String(block.slot_date).trim();
        if (!slotDate) continue;
        const startM = timeToMinutes(block.start_time, false);
        const endM = timeToMinutes(block.end_time, true);
        for (let t = startM; t + durationMinutes <= endM; t += durationMinutes) {
          expanded.push({
            slot_date: slotDate,
            start_time: minutesToTime(t),
            end_time: minutesToTime(t + durationMinutes),
          });
        }
      }
      if (expanded.length > 0) {
        await repos.tournamentGroupSlots.createMany(tournament.id, expanded);
      }
    }

    return NextResponse.json(tournament);
  } catch (error) {
    const limited = planLimitResponse(error);
    if (limited) return limited;
    if (error instanceof Error && error.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error("POST /tournaments error:", error);
    const message = error instanceof Error ? error.message : "Internal server error";
    if (/tournaments_format_check|points_target|americano_/i.test(message)) {
      return NextResponse.json({ error: "Falta aplicar scripts/add-americano-tournaments.sql en la base." }, { status: 503 });
    }
    return NextResponse.json(
      { error: publicFailureMessage(error) },
      { status: 500 }
    );
  }
}
