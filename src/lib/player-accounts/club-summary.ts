import type { SupabaseClient } from "@supabase/supabase-js";
import { createServiceClient } from "@/lib/supabase/service";
import { loadClubSchedule, type ClubSchedule } from "@/lib/clubs/load-club";
import { todayInTimeZone } from "@/lib/clubs/schedule";
import { isCourtReservationsEnabledServer } from "@/lib/court-reservations-flag";
import { buildCategoryRanking, sumPointsByPlayer, type RankingCategoryMeta, type RankingPlayer } from "@/lib/category-ranking";
import { findImmediateLowerCategoryId } from "@/lib/category-skill-order";
import { CLASS_DURATION_MINUTES, endTimeAfter, formatTimeShort } from "@/lib/class-time";
import { computePlayerRegistrationAmount, isMissingRegistrationDiscountColumn } from "@/lib/registration-pricing";
import { listPlayerBookings } from "./booking";
import { loadClubAccountContextById } from "./club-settings";
import { getCurrentPlayerForClub } from "./current-player";
import { PlayerAccountError } from "./types";
import {
  debtFromItems,
  openOrderBalance,
  sortTournaments,
  summaryBlock,
  type PlayerClubSummary,
  type SummaryClass,
  type SummaryDebt,
  type SummaryDebtItem,
  type SummaryPacks,
  type SummaryRanking,
  type SummaryTournament,
  type SummaryTournaments,
} from "./club-summary-core";

const MAX_TOURNAMENTS = 6;
const MAX_BOOKINGS = 5;

/** El club y la ficha salen siempre de la vinculación activa, nunca del cliente. */
type Scope = { service: SupabaseClient; clubId: number; playerId: number; club: ClubSchedule; today: string };

type CategoryRow = RankingCategoryMeta & { id: number };

type TournamentRow = {
  id: number;
  name: string;
  status: string;
  start_date: string | null;
  registration_fee: number | string | null;
  is_puntuable: boolean;
  is_category_specific: boolean;
  is_suma_13_damas: boolean;
  category_id: number | null;
};

type TeamRow = { id: number; is_substitute: boolean; tournament: TournamentRow };

function one<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

function rowsOf<T>(result: { data: unknown; error: { message: string } | null }): T[] {
  if (result.error) throw new Error(result.error.message);
  return (result.data ?? []) as T[];
}

async function loadPacks({ service, clubId, playerId }: Scope): Promise<SummaryPacks> {
  const [balance, packs] = await Promise.all([
    service.from("player_slot_balances").select("balance").eq("club_id", clubId).eq("player_id", playerId),
    // La vista no expone club_id; la ficha ya se validó contra el club.
    service
      .from("slot_pack_balances")
      .select("id, name, credits, remaining, sold_at")
      .eq("player_id", playerId)
      .gt("remaining", 0)
      .order("sold_at", { ascending: true }),
  ]);
  return {
    credits: Number(rowsOf<{ balance: number }>(balance)[0]?.balance ?? 0),
    packs: rowsOf<{ id: number; name: string; credits: number; remaining: number; sold_at: string }>(packs).map((row) => ({
      id: Number(row.id),
      name: String(row.name),
      credits: Number(row.credits),
      remaining: Number(row.remaining),
      soldAt: String(row.sold_at).slice(0, 10),
    })),
  };
}

async function loadCategories(service: SupabaseClient): Promise<CategoryRow[]> {
  return rowsOf<CategoryRow>(await service.from("categories").select("id, name, type, display_order"));
}

async function loadPlayerCategories({ service, clubId, playerId }: Scope) {
  const player = rowsOf<{ category_id: number | null; female_category_id: number | null }>(
    await service.from("players").select("category_id, female_category_id").eq("club_id", clubId).eq("id", playerId)
  )[0];
  if (!player) throw new Error("Ficha no encontrada");
  return player;
}

async function loadRanking(scope: Scope, category: CategoryRow, categories: CategoryRow[], year: number): Promise<SummaryRanking> {
  const { service, clubId, playerId } = scope;
  const lowerId = findImmediateLowerCategoryId(categories, category.id);
  const points = rowsOf<{ player_id: number; category_id: number; points: number }>(
    await service
      .from("player_tournament_points")
      .select("player_id, category_id, points")
      .eq("club_id", clubId)
      .eq("year", year)
      .in("category_id", lowerId == null ? [category.id] : [category.id, lowerId])
  );
  const playerIds = Array.from(new Set(points.map((row) => row.player_id)));
  const players = playerIds.length
    ? rowsOf<RankingPlayer>(
        await service
          .from("players")
          .select("id, first_name, last_name, category_id, female_category_id")
          .eq("club_id", clubId)
          .in("id", playerIds)
      )
    : [];
  const rows = buildCategoryRanking({
    categoryId: category.id,
    category,
    ranking: sumPointsByPlayer(points.filter((row) => row.category_id === category.id)),
    lowerRanking: sumPointsByPlayer(points.filter((row) => row.category_id === lowerId)),
    players,
    categoryMetaById: new Map(categories.map((row) => [row.id, row])),
  });
  const own = rows.find((row) => row.player_id === playerId);
  return {
    categoryName: category.name,
    points: own?.total_points ?? 0,
    position: own?.position ?? null,
    totalPlayers: rows.length,
    tournamentsPlayed: own?.tournaments_played ?? 0,
  };
}

async function loadTeams({ service, clubId, playerId }: Scope): Promise<TeamRow[]> {
  const rows = rowsOf<{ id: number; is_substitute: boolean; tournament: TournamentRow | TournamentRow[] | null }>(
    await service
      .from("tournament_teams")
      .select(
        "id, is_substitute, tournament:tournaments!tournament_id(id, name, status, start_date, registration_fee, is_puntuable, is_category_specific, is_suma_13_damas, category_id)"
      )
      .eq("club_id", clubId)
      .or(`player1_id.eq.${playerId},player2_id.eq.${playerId}`)
  );
  return rows.flatMap((row) => {
    const tournament = one(row.tournament);
    if (!tournament || tournament.status === "cancelled") return [];
    return [{ id: Number(row.id), is_substitute: Boolean(row.is_substitute), tournament }];
  });
}

/** Americanos individuales. Si el club todavía no tiene esa tabla, no hay inscripciones. */
async function loadIndividualEntries({ service, clubId, playerId }: Scope) {
  const result = await service
    .from("tournament_entries")
    .select("tournament:tournaments!tournament_id(id, name, status, start_date)")
    .eq("club_id", clubId)
    .eq("player_id", playerId);
  if (result.error?.code === "42P01" || result.error?.code === "PGRST205") return [];
  type Entry = Pick<TournamentRow, "id" | "name" | "status" | "start_date">;
  return rowsOf<{ tournament: Entry | Entry[] | null }>(result).flatMap((row) => {
    const tournament = one(row.tournament);
    return tournament && tournament.status !== "cancelled" ? [tournament] : [];
  });
}

async function loadTournaments(scope: Scope): Promise<SummaryTournaments> {
  const { service, clubId, playerId, today } = scope;
  const year = Number(today.slice(0, 4));
  const [categories, player, teams, entries, pointsResult] = await Promise.all([
    loadCategories(service),
    loadPlayerCategories(scope),
    loadTeams(scope),
    loadIndividualEntries(scope),
    service
      .from("player_tournament_points")
      .select("tournament_id, category_id, year, points, round_reached")
      .eq("club_id", clubId)
      .eq("player_id", playerId),
  ]);
  const ownPoints = rowsOf<{ tournament_id: number; category_id: number; year: number; points: number; round_reached: string }>(pointsResult);
  const pointsByTournament = new Map(ownPoints.map((row) => [row.tournament_id, row]));

  // Su categoría va siempre. También las superiores en las que sumó puntos este año, donde el admin lo ve en el ranking.
  const ownCategoryIds = [player.category_id, player.female_category_id];
  const playedCategoryIds = ownPoints.filter((row) => row.year === year).map((row) => row.category_id);
  const rankings = (
    await Promise.all(
      categories
        .filter((row) => ownCategoryIds.includes(row.id) || playedCategoryIds.includes(row.id))
        .map(async (row) => ({ own: ownCategoryIds.includes(row.id), ranking: await loadRanking(scope, row, categories, year) }))
    )
  )
    .filter((row) => row.own || row.ranking.position != null)
    .map((row) => row.ranking);

  const byId = new Map<number, SummaryTournament>();
  const add = (row: Pick<TournamentRow, "id" | "name" | "status" | "start_date">, isSubstitute: boolean) => {
    const result = pointsByTournament.get(row.id);
    byId.set(row.id, {
      id: Number(row.id),
      name: row.name,
      startDate: row.start_date ? String(row.start_date).slice(0, 10) : null,
      status: row.status,
      finished: row.status === "finished",
      isSubstitute,
      roundReached: result?.round_reached ?? null,
      points: result ? Number(result.points) : null,
    });
  };
  for (const team of teams) add(team.tournament, team.is_substitute);
  for (const entry of entries) add(entry, false);
  const tournaments = sortTournaments(Array.from(byId.values()));

  return { year, rankings, tournaments: tournaments.slice(0, MAX_TOURNAMENTS), totalTournaments: tournaments.length };
}

async function loadClasses({ service, clubId, playerId }: Scope): Promise<SummaryClass[]> {
  type Named = { name: string } | { name: string }[] | null;
  type Schedule = {
    id: number;
    name: string | null;
    weekday: number;
    start_time: string;
    duration_minutes: number;
    is_active: boolean;
    court: Named;
    professor: Named;
  };
  const rows = rowsOf<{ schedule: Schedule | Schedule[] | null }>(
    await service
      .from("class_enrollments")
      .select(
        "schedule:schedule_id(id, name, weekday, start_time, duration_minutes, is_active, court:court_id(name), professor:professor_id(name))"
      )
      .eq("club_id", clubId)
      .eq("player_id", playerId)
      .is("ended_on", null)
  );
  return rows
    .flatMap((row) => {
      const schedule = one(row.schedule);
      if (!schedule?.is_active) return [];
      const duration = Number(schedule.duration_minutes) || CLASS_DURATION_MINUTES;
      return [
        {
          id: Number(schedule.id),
          name: schedule.name?.trim() || null,
          weekday: Number(schedule.weekday),
          startTime: formatTimeShort(schedule.start_time),
          endTime: formatTimeShort(endTimeAfter(schedule.start_time, duration)),
          courtName: one(schedule.court)?.name ?? null,
          professorName: one(schedule.professor)?.name ?? null,
        },
      ];
    })
    .sort((a, b) => ((a.weekday + 6) % 7) - ((b.weekday + 6) % 7) || a.startTime.localeCompare(b.startTime));
}

async function buffetDebt({ service, clubId, playerId }: Scope): Promise<SummaryDebtItem[]> {
  const orders = rowsOf<{
    id: number;
    total_amount: number | string | null;
    discount_percentage: number | string | null;
    discount_amount: number | string | null;
    items: Array<{ quantity: number; unit_price: number | string }> | null;
  }>(
    await service
      .from("orders")
      .select("id, total_amount, discount_percentage, discount_amount, items:order_items(quantity, unit_price)")
      .eq("club_id", clubId)
      .eq("player_id", playerId)
      .eq("status", "open")
  );
  if (orders.length === 0) return [];
  const payments = rowsOf<{ order_id: number; amount: number | string }>(
    await service
      .from("transactions")
      .select("order_id, amount")
      .eq("club_id", clubId)
      .in("order_id", orders.map((order) => order.id))
      .eq("type", "income")
      .eq("status", "completed")
  );
  return orders.map((order) => ({
    kind: "buffet" as const,
    label: "Cuenta de cantina",
    amount: openOrderBalance({
      ...order,
      items: order.items ?? [],
      payments: payments.filter((payment) => payment.order_id === order.id),
    }),
  }));
}

async function classDebt({ service, clubId, playerId }: Scope): Promise<SummaryDebtItem[]> {
  const charges = rowsOf<{ year_month: string; amount: number | string }>(
    await service
      .from("class_charges")
      .select("year_month, amount")
      .eq("club_id", clubId)
      .eq("player_id", playerId)
      .eq("status", "pending")
      .order("year_month", { ascending: true })
  );
  return charges.map((row) => ({
    kind: "classes",
    label: `Clases ${row.year_month.slice(5, 7)}/${row.year_month.slice(0, 4)}`,
    amount: Number(row.amount) || 0,
  }));
}

/** Solo torneos sin terminar: en los viejos no siempre se registró el pago y daría deudas falsas. */
async function tournamentDebt(scope: Scope): Promise<SummaryDebtItem[]> {
  const { service, clubId, playerId, club } = scope;
  const teams = (await loadTeams(scope)).filter(
    (team) => !team.is_substitute && team.tournament.status !== "finished" && Number(team.tournament.registration_fee) > 0
  );
  if (teams.length === 0) return [];

  const readPayments = (columns: string) =>
    service
      .from("tournament_registration_payments")
      .select(columns)
      .eq("club_id", clubId)
      .eq("player_id", playerId)
      .in("tournament_team_id", teams.map((team) => team.id));
  let result = await readPayments("tournament_team_id, has_paid, is_registration_free, apply_registration_discount");
  if (isMissingRegistrationDiscountColumn(result.error)) {
    result = await readPayments("tournament_team_id, has_paid, is_registration_free");
  }
  const payments = new Map(
    rowsOf<{
      tournament_team_id: number;
      has_paid: boolean;
      is_registration_free: boolean;
      apply_registration_discount?: boolean;
    }>(result).map((row) => [Number(row.tournament_team_id), row])
  );

  const [categories, player] = await Promise.all([loadCategories(service), loadPlayerCategories(scope)]);
  const categoryOrders = new Map(categories.map((row) => [row.id, row.display_order]));

  return teams.flatMap(({ id, tournament }) => {
    const payment = payments.get(id);
    if (payment?.has_paid) return [];
    const { amount_due } = computePlayerRegistrationAmount({
      registrationFee: Number(tournament.registration_fee) || 0,
      tournament,
      player,
      settings: { puntuable_lower_category_discount_percent: club.registrationDiscountPercent },
      isRegistrationFree: Boolean(payment?.is_registration_free),
      applyRegistrationDiscount: Boolean(payment?.apply_registration_discount),
      categoryOrders,
      tournamentCategoryType: categories.find((row) => row.id === tournament.category_id)?.type ?? null,
    });
    return [{ kind: "tournament" as const, label: `Inscripción ${tournament.name}`, amount: amount_due }];
  });
}

/** Si una fuente falla, falla el bloque entero: un total incompleto sería peor que ninguno. */
async function loadDebt(scope: Scope): Promise<SummaryDebt> {
  const { club } = scope;
  const groups = await Promise.all([
    club.moduleBuffet ? buffetDebt(scope) : [],
    club.moduleClasses ? classDebt(scope) : [],
    club.moduleTournaments ? tournamentDebt(scope) : [],
  ]);
  return debtFromItems(groups.flat());
}

export async function listPlayerClubSummaries(userId: string): Promise<PlayerClubSummary[]> {
  const service = createServiceClient();
  const { data: links, error } = await service
    .from("player_account_links")
    .select("club_id")
    .eq("user_id", userId)
    .eq("status", "ACTIVE");
  if (error) throw new PlayerAccountError("No pudimos leer tus datos.", 500, "summary_read_failed");
  if (!links?.length) return [];

  const bookingsPromise = summaryBlock(isCourtReservationsEnabledServer(), () => listPlayerBookings(userId));

  const summaries = await Promise.all(
    links.map(async (link): Promise<PlayerClubSummary | null> => {
      const clubId = Number(link.club_id);
      const [context, current] = await Promise.all([
        loadClubAccountContextById(clubId),
        getCurrentPlayerForClub(userId, clubId),
      ]);
      if (!context.flags.accounts || !current) return null;

      const club = await loadClubSchedule(service, clubId);
      const scope: Scope = {
        service,
        clubId,
        playerId: current.playerId,
        club,
        today: todayInTimeZone(new Date(), club.timezone),
      };
      const [allBookings, packs, tournaments, classes, debt] = await Promise.all([
        bookingsPromise,
        summaryBlock(club.modulePacks, () => loadPacks(scope)),
        summaryBlock(club.moduleTournaments, () => loadTournaments(scope)),
        summaryBlock(club.moduleClasses, () => loadClasses(scope)),
        summaryBlock(club.moduleBuffet || club.moduleClasses || club.moduleTournaments, () => loadDebt(scope)),
      ]);
      const bookings: PlayerClubSummary["bookings"] = !club.moduleReservations
        ? { state: "off" }
        : allBookings.state !== "ok"
          ? allBookings
          : {
              state: "ok",
              data: allBookings.data
                .filter((row) => row.clubId === clubId)
                .slice(0, MAX_BOOKINGS)
                .map(({ slotId, date, startTime, endTime, courtName }) => ({ slotId, date, startTime, endTime, courtName })),
            };
      return { clubId, packs, bookings, tournaments, classes, debt };
    })
  );
  return summaries.filter((row): row is PlayerClubSummary => row !== null);
}
