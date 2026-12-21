import type { SupabaseClient } from "@supabase/supabase-js";
import {
  decryptAccessToken,
  loadCredentialsKey,
} from "@/lib/finance/credentials";
import { requestSettlementReport } from "@/lib/finance/mercadopago-settlement";
import { loadMercadoPagoCourtData, paymentCredentialStatus } from "@/lib/finance/payment-credentials";
import { settlementRequestWindow, type SettlementRequestWindow } from "@/lib/finance/settlement-window";

export type SettlementRequestResult = SettlementRequestWindow & {
  paymentMethodId: number;
  id: string | null;
  status: string | null;
  fileName: string | null;
  error?: string;
};

function failed(paymentMethodId: number, timeZone: string, now: Date, error: string): SettlementRequestResult {
  return { paymentMethodId, ...settlementRequestWindow(now, timeZone), id: null, status: null, fileName: null, error };
}

/** Pide a Mercado Pago el reporte de ayer y de hoy para cada medio de cancha o cantina con token. */
export async function requestClubSettlementReports(
  service: SupabaseClient,
  clubId: number,
  timeZone: string,
  now = new Date(),
): Promise<SettlementRequestResult[]> {
  const data = await loadMercadoPagoCourtData(service, clubId);
  const listed = paymentCredentialStatus(data.methods, data.credentials);
  const tokenOf = new Map(data.credentials.map((row) => [row.payment_method_id, row]));
  console.info(
    `[mercadopago] club=${clubId} medios=${listed.map((method) => method.id).join(",") || "-"} credenciales=${listed.filter((method) => method.configured).map((method) => method.id).join(",") || "-"}`,
  );
  const window = settlementRequestWindow(now, timeZone);
  const results: SettlementRequestResult[] = [];

  for (const method of listed) {
    const stored = tokenOf.get(method.id);
    if (!method.configured || !stored) continue;
    try {
      const token = decryptAccessToken(
        {
          ciphertext: stored.ciphertext,
          iv: stored.iv,
          tag: stored.tag,
          keyVersion: stored.keyVersion,
        },
        loadCredentialsKey(),
      );
      const report = await requestSettlementReport(token, window.beginDate, window.endDate);
      results.push({
        paymentMethodId: method.id,
        ...window,
        id: report.id,
        status: report.status,
        beginDate: report.beginDate ?? window.beginDate,
        endDate: report.endDate ?? window.endDate,
        fileName: report.fileName,
      });
    } catch (error) {
      results.push(failed(
        method.id,
        timeZone,
        now,
        error instanceof Error ? error.message : "No se pudo pedir el reporte.",
      ));
    }
  }

  return results;
}
