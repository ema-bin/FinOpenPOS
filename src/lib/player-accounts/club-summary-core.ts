import { computeDebtSummary } from "@/lib/debt-reminder-message";
import { roundMoney } from "@/lib/order-payment-helpers";

/** off: el complejo no usa ese módulo. error: no se pudo leer; el resto del perfil sigue. */
export type SummaryBlock<T> = { state: "ok"; data: T } | { state: "off" } | { state: "error" };

export type SummaryPacks = {
  credits: number;
  packs: Array<{ id: number; name: string; credits: number; remaining: number; soldAt: string }>;
};

export type SummaryBooking = {
  slotId: number;
  date: string;
  startTime: string;
  endTime: string;
  courtName: string;
};

export type SummaryRanking = {
  categoryName: string;
  points: number;
  position: number | null;
  totalPlayers: number;
  tournamentsPlayed: number;
};

export type SummaryTournament = {
  id: number;
  name: string;
  startDate: string | null;
  status: string;
  finished: boolean;
  isSubstitute: boolean;
  roundReached: string | null;
  points: number | null;
};

export type SummaryTournaments = {
  year: number;
  rankings: SummaryRanking[];
  tournaments: SummaryTournament[];
  totalTournaments: number;
};

export type SummaryClass = {
  id: number;
  name: string | null;
  weekday: number;
  startTime: string;
  endTime: string;
  courtName: string | null;
  professorName: string | null;
};

export type SummaryDebtItem = { kind: "buffet" | "classes" | "tournament"; label: string; amount: number };
export type SummaryDebt = { total: number; items: SummaryDebtItem[] };

export type PlayerClubSummary = {
  clubId: number;
  packs: SummaryBlock<SummaryPacks>;
  bookings: SummaryBlock<SummaryBooking[]>;
  tournaments: SummaryBlock<SummaryTournaments>;
  classes: SummaryBlock<SummaryClass[]>;
  debt: SummaryBlock<SummaryDebt>;
};

export async function summaryBlock<T>(enabled: boolean, load: () => Promise<T>): Promise<SummaryBlock<T>> {
  if (!enabled) return { state: "off" };
  try {
    return { state: "ok", data: await load() };
  } catch (error) {
    console.error("player club summary:", error instanceof Error ? error.message : "error");
    return { state: "error" };
  }
}

/** Saldo de una cuenta de cantina abierta, con el mismo cálculo que usa el admin. */
export function openOrderBalance(order: {
  total_amount: number | string | null;
  discount_percentage: number | string | null;
  discount_amount: number | string | null;
  items: Array<{ quantity: number; unit_price: number | string }>;
  payments: Array<{ amount: number | string }>;
}): number {
  return computeDebtSummary({
    player: null,
    total_amount: Number(order.total_amount) || 0,
    discount_percentage: order.discount_percentage == null ? null : Number(order.discount_percentage),
    discount_amount: order.discount_amount == null ? null : Number(order.discount_amount),
    items: order.items.map((item) => ({
      quantity: Number(item.quantity),
      unit_price: Number(item.unit_price),
      product: null,
    })),
    amount_paid: order.payments.reduce((sum, payment) => sum + (Number(payment.amount) || 0), 0),
  }).balance;
}

export function debtFromItems(items: SummaryDebtItem[]): SummaryDebt {
  const pending = items.filter((item) => item.amount > 0);
  return { items: pending, total: roundMoney(pending.reduce((sum, item) => sum + item.amount, 0)) };
}

/** Primero los torneos sin terminar, del más próximo al más lejano; después los terminados, del más nuevo al más viejo. */
export function sortTournaments(rows: SummaryTournament[]): SummaryTournament[] {
  return [...rows].sort((a, b) => {
    if (a.finished !== b.finished) return a.finished ? 1 : -1;
    const dateA = a.startDate ?? (a.finished ? "" : "9999");
    const dateB = b.startDate ?? (b.finished ? "" : "9999");
    return a.finished ? dateB.localeCompare(dateA) : dateA.localeCompare(dateB);
  });
}
