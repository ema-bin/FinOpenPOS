import type { SupabaseClient } from "@supabase/supabase-js";
import type { ClubSchedule } from "@/lib/clubs/load-club";
import { businessDayRange, courtDayClock, currentBusinessDate } from "@/lib/clubs/schedule";
import { isCourtPaymentScope } from "@/lib/finance/payment-credentials";
import { chargeKey, type ExpectedCharge } from "@/lib/finance/settlement-match";
import { computePlayerRegistrationAmount } from "@/lib/registration-pricing";

export const CLASSES_TOURNAMENTS_SCRIPT = "scripts/add-balance-classes-tournaments.sql";

export type AccountMethod = {
  id: number;
  name?: string;
  scope: string;
  is_mercadopago: boolean;
  settlement_method_id: number | null;
};

export type TournamentPrize = {
  tournamentId: number;
  tournamentName: string;
  percent: number;
  collectedCents: number;
  prizeCents: number;
};

export type ClassTournamentCharges = {
  charges: Array<ExpectedCharge & { date: string }>;
  prizes: TournamentPrize[];
  cashPaymentMethodId: number | null;
  /** Script que falta correr. Mientras falte, el balance sigue solo con canchas. */
  pendingScript: string | null;
};

function isCashMethod(method: { name?: string | null; is_mercadopago: boolean }): boolean {
  return !method.is_mercadopago && /efectivo/i.test(method.name ?? "");
}

type DbError = { code?: string; message: string };

export function missingSchema(error: DbError | null): boolean {
  return error != null && ["42703", "42P01", "PGRST200", "PGRST204", "PGRST205"].includes(error.code ?? "");
}

function normalizedMethodName(name: string | null | undefined): string {
  return (name ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

/**
 * Medio de canchas donde entra cada medio de clases o torneos: el vinculado a mano,
 * o el de canchas que se llama igual (el mismo medio cargado en las dos listas).
 * Los que no están en el mapa no se suman al balance.
 */
export function settlementAccounts(methods: AccountMethod[]): Map<number, number> {
  const courtMethods = methods.filter((method) => isCourtPaymentScope(method.scope));
  const courtIds = new Set(courtMethods.map((method) => method.id));
  const byName = new Map<string, AccountMethod>();
  for (const court of [...courtMethods].sort(
    (a, b) => Number(b.scope === "COURT") - Number(a.scope === "COURT") || a.id - b.id,
  )) {
    const key = normalizedMethodName(court.name);
    if (key && !byName.has(key)) byName.set(key, court);
  }
  const result = new Map<number, number>();
  for (const method of methods) {
    if (courtIds.has(method.id)) {
      result.set(method.id, method.id);
    } else if (method.settlement_method_id != null && courtIds.has(method.settlement_method_id)) {
      result.set(method.id, method.settlement_method_id);
    } else {
      const match = byName.get(normalizedMethodName(method.name));
      if (match) result.set(method.id, match.id);
    }
  }
  return result;
}

export function prizeCents(collectedCents: number, percent: number): number {
  return Math.round((collectedCents * percent) / 100);
}

/** class_charges.paid_at es TIMESTAMP en UTC y llega sin zona. */
export function utcInstant(value: string): Date {
  return new Date(/(Z|[+-]\d{2}(:?\d{2})?)$/.test(value) ? value : `${value.replace(" ", "T")}Z`);
}

function one<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

type Person = { first_name: string | null; last_name: string | null };

function nameOf(player: Person | null): string {
  return `${player?.first_name ?? ""} ${player?.last_name ?? ""}`.trim() || "Sin jugador";
}

type ClassRow = {
  id: number;
  year_month: string;
  amount: number | string;
  payment_method_id: number | null;
  paid_at: string;
  player: Person | Person[] | null;
};

type TournamentRow = {
  id: number;
  name: string;
  status: string;
  registration_fee: number | string | null;
  is_puntuable: boolean;
  is_category_specific: boolean;
  is_suma_13_damas: boolean;
  category_id: number | null;
  prize_percent: number | string | null;
};

type PricedPlayer = Person & { category_id: number | null; female_category_id: number | null };

type RegistrationRow = {
  id: number;
  payment_method_id: number | null;
  is_registration_free: boolean;
  apply_registration_discount: boolean;
  paid_at: string;
  team: { is_substitute: boolean } | { is_substitute: boolean }[] | null;
  player: PricedPlayer | PricedPlayer[] | null;
  tournament: TournamentRow | TournamentRow[] | null;
};

/** Cuotas de clases (por fecha de pago) e inscripciones de torneos (en la fecha del último partido del torneo). */
export async function loadClassTournamentCharges(
  service: SupabaseClient,
  club: ClubSchedule,
  startDate: string,
  endDate: string,
): Promise<ClassTournamentCharges> {
  const clock = courtDayClock(club.timezone);
  const from = businessDayRange(startDate, clock).start.toISOString();
  const to = businessDayRange(endDate, clock).end.toISOString();

  const [methods, settings, classes, matches, categories] = await Promise.all([
    service
      .from("payment_methods")
      .select("id, name, scope, is_mercadopago, settlement_method_id")
      .eq("club_id", club.id),
    service.from("clubs").select("tournament_prize_percent").eq("id", club.id).maybeSingle(),
    service
      .from("class_charges")
      .select("id, year_month, amount, payment_method_id, paid_at, player:player_id(first_name, last_name)")
      .eq("club_id", club.id)
      .eq("status", "paid")
      .gte("paid_at", from)
      .lt("paid_at", to),
    service
      .from("tournament_matches")
      .select("tournament_id, match_date")
      .eq("club_id", club.id)
      .gte("match_date", startDate)
      .lte("match_date", endDate),
    service.from("categories").select("id, type, display_order"),
  ]);
  for (const result of [methods, settings, classes, matches, categories]) {
    if (missingSchema(result.error)) {
      return { charges: [], prizes: [], cashPaymentMethodId: null, pendingScript: CLASSES_TOURNAMENTS_SCRIPT };
    }
    if (result.error) throw new Error(result.error.message);
  }

  // Los que jugaron en el período y siguen después van en una fecha posterior.
  const playedIds = Array.from(new Set((matches.data ?? []).map((row) => Number(row.tournament_id))));
  const later = playedIds.length > 0
    ? await service
        .from("tournament_matches")
        .select("tournament_id, match_date")
        .eq("club_id", club.id)
        .in("tournament_id", playedIds)
        .gt("match_date", endDate)
    : { data: [], error: null };
  if (later.error) throw new Error(later.error.message);

  const lastMatchByTournament = new Map<number, string>();
  for (const row of [...(matches.data ?? []), ...(later.data ?? [])]) {
    const tournamentId = Number(row.tournament_id);
    const matchDate = row.match_date ? String(row.match_date).slice(0, 10) : "";
    if (!tournamentId || !matchDate) continue;
    const prev = lastMatchByTournament.get(tournamentId);
    if (!prev || matchDate > prev) lastMatchByTournament.set(tournamentId, matchDate);
  }
  const tournamentIds = Array.from(lastMatchByTournament.entries())
    .filter(([, lastDate]) => lastDate >= startDate && lastDate <= endDate)
    .map(([tournamentId]) => tournamentId);

  const registrations = tournamentIds.length > 0
    ? await service
        .from("tournament_registration_payments")
        .select(`
          id, payment_method_id, is_registration_free, apply_registration_discount, paid_at,
          team:tournament_team_id(is_substitute),
          player:player_id(first_name, last_name, category_id, female_category_id),
          tournament:tournament_id(
            id, name, status, registration_fee, is_puntuable, is_category_specific,
            is_suma_13_damas, category_id, prize_percent
          )
        `)
        .eq("club_id", club.id)
        .eq("has_paid", true)
        .in("tournament_id", tournamentIds)
    : { data: [], error: null };
  if (missingSchema(registrations.error)) {
    return { charges: [], prizes: [], cashPaymentMethodId: null, pendingScript: CLASSES_TOURNAMENTS_SCRIPT };
  }
  if (registrations.error) throw new Error(registrations.error.message);

  const methodRows: AccountMethod[] = (methods.data ?? []).map((row) => ({
    id: Number(row.id),
    name: row.name == null ? "" : String(row.name),
    scope: String(row.scope),
    is_mercadopago: row.is_mercadopago === true,
    settlement_method_id: row.settlement_method_id == null ? null : Number(row.settlement_method_id),
  }));
  const accountOf = settlementAccounts(methodRows);
  const courtCash = methodRows.find((method) => isCourtPaymentScope(method.scope) && isCashMethod(method)) ?? null;
  const dateOf = (paidAt: string) => currentBusinessDate(utcInstant(paidAt), clock);
  const charges: ClassTournamentCharges["charges"] = [];

  for (const row of (classes.data ?? []) as unknown as ClassRow[]) {
    const account = accountOf.get(Number(row.payment_method_id));
    const amountCents = Math.round(Number(row.amount) * 100);
    if (account == null || !(amountCents > 0)) continue;
    const classChargeId = Number(row.id);
    charges.push({
      key: chargeKey({ kind: "class_charge", courtSlotId: null, seatIndex: null, packId: null, classChargeId }),
      kind: "class_charge",
      paymentMethodId: account,
      amountCents,
      courtSlotId: null,
      seatIndex: null,
      packId: null,
      orderId: null,
      classChargeId,
      label: `Clases ${row.year_month} · ${nameOf(one(row.player))}`,
      date: dateOf(row.paid_at),
    });
  }

  const categoryRows = categories.data ?? [];
  const categoryOrders = new Map(categoryRows.map((row) => [Number(row.id), Number(row.display_order)]));
  const clubPercent = Number(settings.data?.tournament_prize_percent) || 0;
  const prizes = new Map<number, TournamentPrize>();

  for (const row of (registrations.data ?? []) as unknown as RegistrationRow[]) {
    const tournament = one(row.tournament);
    const player = one(row.player);
    // Igual que la pestaña Pagos del torneo: los suplentes no cuentan.
    if (!tournament || !player || one(row.team)?.is_substitute) continue;
    const type = categoryRows.find((category) => Number(category.id) === tournament.category_id)?.type;
    const { amount_due } = computePlayerRegistrationAmount({
      registrationFee: Number(tournament.registration_fee) || 0,
      tournament,
      player,
      settings: { puntuable_lower_category_discount_percent: club.registrationDiscountPercent },
      isRegistrationFree: Boolean(row.is_registration_free),
      applyRegistrationDiscount: Boolean(row.apply_registration_discount),
      categoryOrders,
      tournamentCategoryType: type === "libre" || type === "damas" ? type : null,
    });
    const amountCents = Math.round(amount_due * 100);
    if (amountCents <= 0) continue;

    // El premio sale de todo lo inscripto, sin importar el medio con el que se pagó.
    if (tournament.status !== "cancelled") {
      const percent = tournament.prize_percent == null ? clubPercent : Number(tournament.prize_percent);
      const prize = prizes.get(tournament.id) ?? {
        tournamentId: tournament.id,
        tournamentName: tournament.name,
        percent,
        collectedCents: 0,
        prizeCents: 0,
      };
      prize.collectedCents += amountCents;
      prizes.set(tournament.id, prize);
    }

    const methodId = Number(row.payment_method_id);
    const account = accountOf.get(methodId);
    if (account == null) continue;
    const tournamentPaymentId = Number(row.id);
    charges.push({
      key: chargeKey({ kind: "tournament_payment", courtSlotId: null, seatIndex: null, packId: null, tournamentPaymentId }),
      kind: "tournament_payment",
      paymentMethodId: account,
      amountCents,
      courtSlotId: null,
      seatIndex: null,
      packId: null,
      orderId: null,
      tournamentPaymentId,
      label: `${tournament.name} · ${nameOf(player)}`,
      date: lastMatchByTournament.get(tournament.id) ?? dateOf(row.paid_at),
    });
  }

  return {
    charges,
    prizes: Array.from(prizes.values())
      .filter((prize) => prize.percent > 0)
      .map((prize) => ({ ...prize, prizeCents: prizeCents(prize.collectedCents, prize.percent) }))
      .sort((a, b) => a.tournamentName.localeCompare(b.tournamentName, "es")),
    cashPaymentMethodId: courtCash?.id ?? null,
    pendingScript: null,
  };
}
