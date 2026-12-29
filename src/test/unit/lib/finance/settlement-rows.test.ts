import { describe, expect, it, vi } from "vitest";
import {
  downloadSettlementReport,
  isSettlementCsvBody,
  isSettlementCsvName,
  listSettlementReports,
  parseSettlementReportList,
  requestSettlementReport,
} from "@/lib/finance/mercadopago-settlement";
import {
  parseSettlementCsv,
  settlementInserts,
  settlementSourceId,
} from "@/lib/finance/settlement-rows";

const csv = [
  "SOURCE_ID,TRANSACTION_TYPE,TRANSACTION_AMOUNT,DESCRIPTION",
  "1001,SETTLEMENT,13000.00,turno",
  "1001,REFUND,-13000.00,devolución",
  '"1002","SETTLEMENT","9000,50","turno, noche"',
].join("\n");

describe("filas de liquidación", () => {
  it("guarda todas las columnas y no usa SOURCE_ID como fila única", () => {
    const rows = parseSettlementCsv(csv);
    expect(rows).toHaveLength(3);
    expect(rows[2]).toEqual({
      SOURCE_ID: "1002",
      TRANSACTION_TYPE: "SETTLEMENT",
      TRANSACTION_AMOUNT: "9000,50",
      DESCRIPTION: "turno, noche",
    });
    expect(settlementSourceId(rows[0])).toBe("1001");
    expect(settlementSourceId(rows[1])).toBe("1001");

    const first = settlementInserts(rows, new Set());
    expect(first.insert).toHaveLength(3);
    expect(first.insert[0].sourceId).toBe(first.insert[1].sourceId);
    expect(first.insert[0].fingerprint).not.toBe(first.insert[1].fingerprint);

    const again = settlementInserts(rows, new Set(first.insert.map((row) => row.fingerprint)));
    expect(again.insert).toHaveLength(0);
    expect(again.skipped).toBe(3);
  });

  it("lee el reporte real y separa fee_amount", () => {
    const sample = [
      "SOURCE_ID;PAYMENT_METHOD_TYPE;TRANSACTION_TYPE;TRANSACTION_AMOUNT;TRANSACTION_DATE;FEE_AMOUNT;SETTLEMENT_DATE;REAL_AMOUNT;TAXES_AMOUNT;BUSINESS_UNIT;SUB_UNIT;MONEY_RELEASE_DATE",
      "1753365476297;;SETTLEMENT;682.24;2026-11-19T00:33:26.000-03:00;0.00;2026-11-19T00:33:26.000-03:00;682.24;0.00;;;",
    ].join("\n");
    const [row] = settlementInserts(parseSettlementCsv(sample), new Set()).insert;
    expect(row.feeAmount).toBe(0);
    expect(row.transactionAmount).toBe(682.24);
    expect(row.realAmount).toBe(682.24);
    expect(row.taxesAmount).toBe(0);
    expect(row.transactionType).toBe("SETTLEMENT");
    expect(row.paymentMethodType).toBeNull();
    expect(row.moneyReleaseDate).toBeNull();
    expect(row.transactionDate).toBe("2026-11-19T03:33:26.000Z");
    expect(row.payload.FEE_AMOUNT).toBe("0.00");
  });

  it("lee un reporte separado por punto y coma", () => {
    const rows = parseSettlementCsv("SOURCE_ID;TRANSACTION_TYPE\n55;SETTLEMENT\n");
    expect(rows).toEqual([{ SOURCE_ID: "55", TRANSACTION_TYPE: "SETTLEMENT" }]);
  });
});

describe("lista de reportes", () => {
  it("se queda con los archivos que se pueden descargar", () => {
    const reports = parseSettlementReportList([
      {
        id: 123,
        file_name: "settlement-report-2016-01-20.csv",
        begin_date: "2016-01-01T00:00:00Z",
        end_date: "2016-01-20T23:59:59Z",
        created_from: "manual",
      },
      { id: 4, file_name: "../secreto.csv" },
      { status: "pending" },
    ]);
    expect(reports).toEqual([
      {
        id: "123",
        fileName: "settlement-report-2016-01-20.csv",
        beginDate: "2016-01-01T00:00:00Z",
        endDate: "2016-01-20T23:59:59Z",
        createdFrom: "manual",
      },
    ]);
  });

  it("lee los reportes del catálogo search, incluidos los que /list no devuelve", async () => {
    const fetchImpl = vi.fn(async (url: string) => {
      expect(String(url)).toContain("/v1/account/settlement_report/search?limit=50&offset=0");
      return new Response(
        JSON.stringify({
          paging: { total: 2, limit: 50, offset: 0 },
          results: [
            {
              id: 104464837,
              status: "processed",
              file_name: "settlement-182299452-manual-2026-12-03-111621.csv",
              begin_date: "2026-12-02T03:00:00Z",
              end_date: "2026-12-04T02:59:59Z",
            },
            { id: 9, status: "pending" },
          ],
        }),
        { status: 200 },
      );
    });
    const reports = await listSettlementReports("token", fetchImpl as typeof fetch);
    expect(reports).toEqual([
      {
        id: "104464837",
        fileName: "settlement-182299452-manual-2026-12-03-111621.csv",
        beginDate: "2026-12-02T03:00:00Z",
        endDate: "2026-12-04T02:59:59Z",
        createdFrom: null,
      },
    ]);
  });

  it("sigue la redirección del archivo sin reenviar el token", async () => {
    const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).includes("api.mercadopago.com")) {
        return new Response(null, {
          status: 302,
          headers: { location: "https://files.example/a.csv" },
        });
      }
      expect(init?.headers).toEqual({});
      return new Response("SOURCE_ID\n1\n", { status: 200 });
    });
    const csv = await downloadSettlementReport("token-secret", "settlement-1.csv", fetchImpl as typeof fetch);
    expect(csv).toContain("SOURCE_ID");
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("no trata un Excel de Mercado Pago como liquidación CSV", () => {
    expect(isSettlementCsvName("settlement_v2-57922868-2026-11-22-012415.csv")).toBe(true);
    expect(isSettlementCsvName("settlement-182299452-manual-2025-10-29-113033.xlsx")).toBe(false);
    expect(isSettlementCsvBody("SOURCE_ID;TRANSACTION_AMOUNT\n1;10.00\n")).toBe(true);
    expect(isSettlementCsvBody("PK\u0003\u0004excel")).toBe(false);
  });

  it("crea la configuración inicial y reintenta si Mercado Pago responde 404 al pedir el reporte", async () => {
    const calls: string[] = [];
    const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
      calls.push(`${init?.method ?? "GET"} ${url}`);
      if (calls.length === 1) {
        return new Response("", { status: 404 });
      }
      if (calls.length === 2) {
        expect(url).toBe("https://api.mercadopago.com/v1/account/settlement_report/config");
        const body = JSON.parse(String(init?.body)) as { columns: Array<{ key: string }>; file_name_prefix: string };
        expect(body.file_name_prefix).toBe("settlement-report");
        expect(body.columns.map((c) => c.key)).toContain("SOURCE_ID");
        expect(body.columns.map((c) => c.key)).toContain("FEE_AMOUNT");
        return new Response(JSON.stringify({ file_name_prefix: "settlement-report" }), { status: 200 });
      }
      return new Response(
        JSON.stringify({
          id: 99,
          status: "pending",
          begin_date: "2026-12-28T03:00:00Z",
          end_date: "2026-12-30T02:59:59Z",
        }),
        { status: 202 },
      );
    });

    const result = await requestSettlementReport(
      "token-prod",
      "2026-12-28T03:00:00Z",
      "2026-12-30T02:59:59Z",
      fetchImpl as typeof fetch,
    );

    expect(calls).toEqual([
      "POST https://api.mercadopago.com/v1/account/settlement_report",
      "POST https://api.mercadopago.com/v1/account/settlement_report/config",
      "POST https://api.mercadopago.com/v1/account/settlement_report",
    ]);
    expect(result).toEqual({
      id: "99",
      status: "pending",
      beginDate: "2026-12-28T03:00:00Z",
      endDate: "2026-12-30T02:59:59Z",
      fileName: null,
    });
  });
});
