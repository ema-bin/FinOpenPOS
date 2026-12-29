import type { SupabaseClient } from "@supabase/supabase-js";
import type { SettlementMarkInput } from "@/lib/finance/settlement-match";

function idOf(value: unknown): number | null {
  return value == null ? null : Number(value);
}

/** Lee todas las columnas: las que todavía no existen en la base quedan en null. */
export async function loadSettlementMarks(
  service: SupabaseClient,
  clubId: number,
  rowIds: number[],
): Promise<{ marks: SettlementMarkInput[]; error: { code?: string; message: string } | null }> {
  if (rowIds.length === 0) return { marks: [], error: null };
  const { data, error } = await service
    .from("mp_settlement_matches")
    .select("*")
    .eq("club_id", clubId)
    .in("settlement_row_id", rowIds);
  if (error) return { marks: [], error };
  return {
    marks: (data ?? []).map((mark) => ({
      rowId: Number(mark.settlement_row_id),
      kind: mark.kind as SettlementMarkInput["kind"],
      courtSlotId: idOf(mark.court_slot_id),
      seatIndex: idOf(mark.seat_index),
      packId: idOf(mark.pack_id),
      orderId: idOf(mark.order_id),
      classChargeId: idOf(mark.class_charge_id),
      tournamentPaymentId: idOf(mark.tournament_payment_id),
    })),
    error: null,
  };
}
