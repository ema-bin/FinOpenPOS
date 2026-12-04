import { describe, expect, it } from "vitest";
import { settlementRowRecords } from "@/lib/finance/import-settlements";
import type { SettlementInsert } from "@/lib/finance/settlement-rows";

const row: SettlementInsert = {
  sourceId: "1",
  fingerprint: "abc",
  payload: { SOURCE_ID: "1" },
  paymentMethodType: "account_money",
  transactionType: "SETTLEMENT",
  transactionAmount: 10,
  transactionDate: "2026-12-03T00:00:00.000Z",
  feeAmount: 1,
  settlementDate: null,
  realAmount: 9,
  taxesAmount: null,
  businessUnit: null,
  subUnit: null,
  moneyReleaseDate: null,
};

describe("filas del reporte de liquidación", () => {
  it("arma el mismo registro que guarda la función junto con el encabezado", () => {
    expect(settlementRowRecords([row])).toEqual([
      {
        source_id: "1",
        payment_method_type: "account_money",
        transaction_type: "SETTLEMENT",
        transaction_amount: 10,
        transaction_date: "2026-12-03T00:00:00.000Z",
        fee_amount: 1,
        settlement_date: null,
        real_amount: 9,
        taxes_amount: null,
        business_unit: null,
        sub_unit: null,
        money_release_date: null,
        row_fingerprint: "abc",
        payload: { SOURCE_ID: "1" },
      },
    ]);
  });
});
