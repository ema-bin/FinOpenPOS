import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ClubSchedule } from "@/lib/clubs/load-club";
import {
  CLASSES_TOURNAMENTS_SCRIPT,
  loadClassTournamentCharges,
  settlementAccounts,
  utcInstant,
} from "@/lib/finance/class-tournament-charges";
import { crossSettlements, expectedBySource } from "@/lib/finance/settlement-match";
import { parsePrizePercent } from "@/lib/tournament-prize";

type Result = { data: unknown; error: { code?: string; message: string } | null };

function fakeService(tables: Record<string, Result>): SupabaseClient {
  return {
    from(table: string) {
      const result = tables[table];
      const builder: Record<string, unknown> = {
        then: (resolve: (value: Result) => unknown) => Promise.resolve(result).then(resolve),
      };
      for (const name of ["select", "eq", "gte", "gt", "lte", "lt", "in", "maybeSingle"]) builder[name] = () => builder;
      return builder;
    },
  } as unknown as SupabaseClient;
}

const club = {
  id: 1,
  timezone: "America/Argentina/Buenos_Aires",
  registrationDiscountPercent: 20,
} as ClubSchedule;

const methods = [
  { id: 1, name: "PCP.C1", scope: "COURT", is_mercadopago: true, settlement_method_id: null },
  { id: 2, name: "pcp.clases.cintia", scope: "CLASSES", is_mercadopago: false, settlement_method_id: 1 },
  { id: 3, name: "MP Torneos", scope: "TOURNAMENT", is_mercadopago: false, settlement_method_id: 1 },
  { id: 4, name: "EFECTIVO", scope: "TOURNAMENT", is_mercadopago: false, settlement_method_id: null },
  { id: 5, name: "EFECTIVO", scope: "COURT", is_mercadopago: false, settlement_method_id: null },
  { id: 6, name: "Sin vincular", scope: "TOURNAMENT", is_mercadopago: false, settlement_method_id: null },
  { id: 7, name: "PCP.C2", scope: "TOURNAMENT", is_mercadopago: false, settlement_method_id: 1 },
  { id: 8, name: "PCP.C2", scope: "COURT", is_mercadopago: true, settlement_method_id: null },
];

const player = { first_name: "Ana", last_name: "Paz", category_id: null, female_category_id: null };
const tournament = {
  id: 9, name: "Apertura", status: "in_progress", registration_fee: 10000, is_puntuable: false,
  is_category_specific: false, is_suma_13_damas: false, category_id: null, prize_percent: null,
};
const registration = {
  id: 70, payment_method_id: 3, is_registration_free: false, apply_registration_discount: false,
  paid_at: "2026-12-10T15:00:00+00:00", team: { is_substitute: false }, player, tournament,
};

function tables(registrations: unknown[], matchRows?: unknown[]): Record<string, Result> {
  return {
    payment_methods: { data: methods, error: null },
    clubs: { data: { tournament_prize_percent: 30 }, error: null },
    categories: { data: [], error: null },
    tournament_matches: {
      data: matchRows ?? [
        { tournament_id: 9, match_date: "2026-12-12" },
        { tournament_id: 9, match_date: "2026-12-14" },
      ],
      error: null,
    },
    class_charges: {
      data: [
        { id: 50, year_month: "2026-12", amount: "40000", payment_method_id: 2, paid_at: "2026-12-10T15:00:00", player },
        { id: 51, year_month: "2026-12", amount: "40000", payment_method_id: 6, paid_at: "2026-12-10T15:00:00", player },
      ],
      error: null,
    },
    tournament_registration_payments: { data: registrations, error: null },
  };
}

const load = (registrations: unknown[]) =>
  loadClassTournamentCharges(fakeService(tables(registrations)), club, "2026-12-01", "2026-12-31");

describe("clases y torneos en el balance", () => {
  it("une solo los medios que se llaman igual y respeta el vínculo explícito", () => {
    expect(Array.from(settlementAccounts(methods))).toEqual([[1, 1], [2, 1], [3, 1], [4, 5], [5, 5], [7, 1], [8, 8]]);
  });

  it("suma la cuota y la inscripción en la cuenta, y el efectivo de torneos va al efectivo de canchas", async () => {
    const result = await load([registration, { ...registration, id: 71, payment_method_id: 4 }]);
    expect(result.cashPaymentMethodId).toBe(5);
    expect(result.charges.map((charge) => [charge.key, charge.paymentMethodId, charge.amountCents, charge.date])).toEqual([
      ["class:50", 1, 4_000_000, "2026-12-10"],
      ["tournament:70", 1, 1_000_000, "2026-12-14"],
      ["tournament:71", 5, 1_000_000, "2026-12-14"],
    ]);
    expect(expectedBySource(result.charges.filter((c) => c.paymentMethodId === 1))).toEqual({
      courtsCents: 0,
      packsCents: 0,
      classesCents: 4_000_000,
      tournamentsCents: 1_000_000,
    });
    expect(expectedBySource(result.charges.filter((c) => c.paymentMethodId === 5))).toEqual({
      courtsCents: 0,
      packsCents: 0,
      classesCents: 0,
      tournamentsCents: 1_000_000,
    });
    expect(result.prizes).toEqual([
      { tournamentId: 9, tournamentName: "Apertura", percent: 30, collectedCents: 2_000_000, prizeCents: 600_000 },
    ]);
  });

  it("un torneo que cruza de mes va entero al día de su último partido", async () => {
    const crossMonthMatches = [
      { tournament_id: 9, match_date: "2026-10-30" },
      { tournament_id: 9, match_date: "2026-10-31" },
      { tournament_id: 9, match_date: "2026-11-01" },
    ];
    const oct = await loadClassTournamentCharges(
      fakeService(tables([registration], crossMonthMatches)),
      club,
      "2026-10-01",
      "2026-10-31",
    );
    expect(oct.charges.filter((c) => c.kind === "tournament_payment")).toEqual([]);
    expect(oct.prizes).toEqual([]);

    const nov = await loadClassTournamentCharges(
      fakeService(tables([registration], crossMonthMatches)),
      club,
      "2026-11-01",
      "2026-11-30",
    );
    expect(nov.charges.filter((c) => c.kind === "tournament_payment").map((c) => c.date)).toEqual(["2026-11-01"]);
    expect(nov.prizes).toHaveLength(1);
  });

  it("aplica gratis, descuento, suplentes y el porcentaje propio del torneo", async () => {
    const own = { ...tournament, prize_percent: "50" };
    const result = await load([
      { ...registration, tournament: own, apply_registration_discount: true },
      { ...registration, id: 72, tournament: own, is_registration_free: true },
      { ...registration, id: 73, tournament: own, team: { is_substitute: true } },
    ]);
    const paid = result.charges.filter((charge) => charge.kind === "tournament_payment");
    expect(paid.map((charge) => charge.amountCents)).toEqual([800_000]);
    expect(result.prizes[0]).toMatchObject({ percent: 50, prizeCents: 400_000 });
  });

  it("un 0% propio del torneo no usa el general", async () => {
    const result = await load([{ ...registration, tournament: { ...tournament, prize_percent: 0 } }]);
    expect(result.prizes).toEqual([]);
  });

  it("sin el script, avisa y no rompe el balance", async () => {
    const missing = tables([]);
    missing.payment_methods = { data: null, error: { code: "42703", message: "column does not exist" } };
    expect(await loadClassTournamentCharges(fakeService(missing), club, "2026-12-01", "2026-12-31")).toEqual({
      charges: [], prizes: [], cashPaymentMethodId: null, pendingScript: CLASSES_TOURNAMENTS_SCRIPT,
    });
  });

  it("reconoce la marca de una cuota de clases", async () => {
    const { charges } = await load([]);
    const [method] = crossSettlements({
      paymentMethodIds: [1],
      charges,
      rows: [{
        id: 5, paymentMethodId: 1, sourceId: "a", transactionType: "SETTLEMENT", paymentMethodType: "bank_transfer",
        businessUnit: null, subUnit: null, amountCents: 4_000_000, at: "2026-12-10T15:00:00Z",
      }],
      marks: [{ rowId: 5, kind: "class_charge", courtSlotId: null, seatIndex: null, packId: null, orderId: null, classChargeId: 50 }],
    });
    expect(method.rows[0].matched?.key).toBe("class:50");
    expect(method.collectedCents - method.expectedCents).toBe(0);
  });

  it("lee como UTC la fecha sin zona y valida el porcentaje", () => {
    expect(utcInstant("2026-12-10 15:00:00").toISOString()).toBe("2026-12-10T15:00:00.000Z");
    expect(utcInstant("2026-12-10T12:00:00-03:00").toISOString()).toBe("2026-12-10T15:00:00.000Z");
    expect(parsePrizePercent("33.333")).toBe(33.33);
    expect(parsePrizePercent("")).toBeNull();
    expect(parsePrizePercent(101)).toBeNull();
  });
});
