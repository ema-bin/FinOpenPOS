import type { SupabaseClient } from "@supabase/supabase-js";
import {
  CredentialsKeyError,
  decryptAccessToken,
  loadCredentialsKey,
} from "@/lib/finance/credentials";
import {
  downloadSettlementReport,
  isSettlementCsvBody,
  isSettlementCsvName,
  listSettlementReports,
  type MpSettlementReport,
} from "@/lib/finance/mercadopago-settlement";
import { loadMercadoPagoCourtData, paymentCredentialStatus } from "@/lib/finance/payment-credentials";
import { parseSettlementCsv, settlementInserts } from "@/lib/finance/settlement-rows";

const SCRIPT = "scripts/add-mp-settlement-rows.sql";
const CHUNK = 200;

export type SettlementImportCount = {
  paymentMethodId: number;
  importedFiles: number;
  insertedRows: number;
  skippedRows: number;
  skippedFiles: number;
  error?: string;
};

function missingTable(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return error.code === "42P01" || error.code === "PGRST205" || /mp_settlement_/i.test(error.message ?? "");
}

function duplicateKey(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return error.code === "23505" || /duplicate key/i.test(error.message ?? "");
}

async function knownFileNames(
  service: SupabaseClient,
  clubId: number,
  paymentMethodId: number,
): Promise<Set<string>> {
  const found = new Set<string>();
  const page = 1000;
  for (let from = 0; ; from += page) {
    const { data, error } = await service
      .from("mp_settlement_reports")
      .select("file_name")
      .eq("club_id", clubId)
      .eq("payment_method_id", paymentMethodId)
      .order("id", { ascending: true })
      .range(from, from + page - 1);
    if (missingTable(error)) throw new CredentialsKeyError(`Falta aplicar ${SCRIPT}`);
    if (error) throw new Error(error.message);
    for (const row of data ?? []) found.add(String(row.file_name));
    if (!data || data.length < page) break;
  }
  return found;
}

async function knownFingerprints(
  service: SupabaseClient,
  clubId: number,
  paymentMethodId: number,
): Promise<Set<string>> {
  const found = new Set<string>();
  const page = 1000;
  for (let from = 0; ; from += page) {
    const { data, error } = await service
      .from("mp_settlement_rows")
      .select("row_fingerprint")
      .eq("club_id", clubId)
      .eq("payment_method_id", paymentMethodId)
      .order("id", { ascending: true })
      .range(from, from + page - 1);
    if (error) throw new Error(error.message);
    for (const row of data ?? []) found.add(String(row.row_fingerprint));
    if (!data || data.length < page) break;
  }
  return found;
}

function settlementRowRecord(
  clubId: number,
  paymentMethodId: number,
  reportId: number,
  row: ReturnType<typeof settlementInserts>["insert"][number],
) {
  return {
    club_id: clubId,
    payment_method_id: paymentMethodId,
    report_id: reportId,
    source_id: row.sourceId,
    payment_method_type: row.paymentMethodType,
    transaction_type: row.transactionType,
    transaction_amount: row.transactionAmount,
    transaction_date: row.transactionDate,
    fee_amount: row.feeAmount,
    settlement_date: row.settlementDate,
    real_amount: row.realAmount,
    taxes_amount: row.taxesAmount,
    business_unit: row.businessUnit,
    sub_unit: row.subUnit,
    money_release_date: row.moneyReleaseDate,
    row_fingerprint: row.fingerprint,
    payload: row.payload,
  };
}

/** Una fila repetida ya guardada no corta el reporte: se omite y sigue el resto. */
async function insertRows(
  service: SupabaseClient,
  clubId: number,
  paymentMethodId: number,
  reportId: number,
  rows: ReturnType<typeof settlementInserts>["insert"],
): Promise<{ inserted: number; skipped: number }> {
  let inserted = 0;
  let skipped = 0;
  for (let index = 0; index < rows.length; index += CHUNK) {
    const chunk = rows.slice(index, index + CHUNK).map((row) => settlementRowRecord(clubId, paymentMethodId, reportId, row));
    const { data, error } = await service
      .from("mp_settlement_rows")
      .upsert(chunk, { onConflict: "club_id,payment_method_id,row_fingerprint", ignoreDuplicates: true })
      .select("id");
    if (!error) {
      const wrote = data?.length ?? chunk.length;
      inserted += wrote;
      skipped += chunk.length - wrote;
      continue;
    }
    if (!duplicateKey(error)) throw new Error(error.message);
    for (const row of chunk) {
      const single = await service.from("mp_settlement_rows").insert(row);
      if (duplicateKey(single.error)) {
        skipped += 1;
        continue;
      }
      if (single.error) throw new Error(single.error.message);
      inserted += 1;
    }
  }
  return { inserted, skipped };
}

/** Baja los reportes de ese token que todavía no están guardados e inserta las filas nuevas. */
export async function importReadySettlements(
  service: SupabaseClient,
  input: { clubId: number; paymentMethodId: number; userId: string; token: string },
): Promise<Omit<SettlementImportCount, "error">> {
  const reports = await listSettlementReports(input.token);
  const known = await knownFileNames(service, input.clubId, input.paymentMethodId);
  const fingerprints = await knownFingerprints(service, input.clubId, input.paymentMethodId);
  let importedFiles = 0;
  let insertedRows = 0;
  let skippedRows = 0;
  let skippedFiles = 0;

  for (const report of reports) {
    if (known.has(report.fileName)) continue;
    if (!isSettlementCsvName(report.fileName)) {
      skippedFiles += 1;
      continue;
    }
    const csv = await downloadSettlementReport(input.token, report.fileName);
    if (!isSettlementCsvBody(csv)) {
      skippedFiles += 1;
      continue;
    }
    const planned = await saveReport(service, input, report, csv, fingerprints);
    known.add(report.fileName);
    if (!planned) {
      skippedFiles += 1;
      continue;
    }
    importedFiles += 1;
    insertedRows += planned.inserted;
    skippedRows += planned.skipped;
  }

  return {
    paymentMethodId: input.paymentMethodId,
    importedFiles,
    insertedRows,
    skippedRows,
    skippedFiles,
  };
}

async function saveReport(
  service: SupabaseClient,
  input: { clubId: number; paymentMethodId: number; userId: string },
  report: MpSettlementReport,
  csv: string,
  fingerprints: Set<string>,
) {
  const planned = settlementInserts(parseSettlementCsv(csv), fingerprints);
  const { data, error } = await service
    .from("mp_settlement_reports")
    .insert({
      club_id: input.clubId,
      payment_method_id: input.paymentMethodId,
      mp_report_id: report.id,
      file_name: report.fileName,
      begin_date: report.beginDate,
      end_date: report.endDate,
      created_from: report.createdFrom,
      user_uid: input.userId,
    })
    .select("id")
    .single();
  if (duplicateKey(error)) return null;
  if (error) throw new Error(error.message);
  const reportId = Number(data.id);
  try {
    const written = await insertRows(service, input.clubId, input.paymentMethodId, reportId, planned.insert);
    for (const row of planned.insert) fingerprints.add(row.fingerprint);
    return { inserted: written.inserted, skipped: planned.skipped + written.skipped };
  } catch (error) {
    await service.from("mp_settlement_rows").delete().eq("report_id", reportId);
    await service.from("mp_settlement_reports").delete().eq("id", reportId);
    throw error;
  }
}

/** Todos los medios de cancha marcados como Mercado Pago que ya tienen token. */
export async function importClubSettlements(
  service: SupabaseClient,
  clubId: number,
  userId: string,
): Promise<SettlementImportCount[]> {
  const data = await loadMercadoPagoCourtData(service, clubId);
  const listed = paymentCredentialStatus(data.methods, data.credentials);
  const tokenOf = new Map(data.credentials.map((row) => [row.payment_method_id, row]));
  console.info(
    `[mercadopago] club=${clubId} medios=${listed.map((method) => method.id).join(",") || "-"} credenciales=${listed.filter((method) => method.configured).map((method) => method.id).join(",") || "-"}`,
  );
  const results: SettlementImportCount[] = [];

  for (const method of listed) {
    const stored = tokenOf.get(method.id);
    if (!method.configured || !stored) continue;
    const paymentMethodId = method.id;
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
      results.push(await importReadySettlements(service, { clubId, paymentMethodId, userId, token }));
    } catch (error) {
      results.push({
        paymentMethodId,
        importedFiles: 0,
        insertedRows: 0,
        skippedRows: 0,
        skippedFiles: 0,
        error: error instanceof Error ? error.message : "No se pudieron traer las liquidaciones.",
      });
    }
  }

  return results;
}
