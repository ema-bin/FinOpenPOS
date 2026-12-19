#!/usr/bin/env node
/**
 * Consulta pricing_analytics. Lee credenciales del entorno.
 * No imprime tokens. No hardcodea tarifas.
 *
 *   $env:WHATSAPP_ACCESS_TOKEN="..."
 *   $env:WHATSAPP_WABA_ID="..."
 *   node scripts/whatsapp-flows-pricing.mjs --start 1730000000 --end 1730600000
 */
const start = process.argv.includes("--start") ? process.argv[process.argv.indexOf("--start") + 1] : "";
const end = process.argv.includes("--end") ? process.argv[process.argv.indexOf("--end") + 1] : "";
const token = (process.env.WHATSAPP_ACCESS_TOKEN ?? "").trim();
const wabaId = (process.env.WHATSAPP_WABA_ID ?? "").trim();
const version = (process.env.WHATSAPP_GRAPH_API_VERSION ?? "v21.0").trim() || "v21.0";

if (!start || !end || !token || !wabaId) {
  console.error("Faltan --start, --end, WHATSAPP_ACCESS_TOKEN o WHATSAPP_WABA_ID");
  process.exit(1);
}

const url = new URL(`https://graph.facebook.com/${version}/${encodeURIComponent(wabaId)}`);
url.searchParams.set(
  "fields",
  `pricing_analytics.start(${start}).end(${end}).granularity(DAILY).metric_types(VOLUME,COST).dimensions(PRICING_CATEGORY,PRICING_TYPE,PHONE,COUNTRY)`
);

const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
const payload = await response.json().catch(() => ({}));
if (!response.ok) {
  console.error("Meta respondió", response.status, payload?.error?.message ?? "");
  process.exit(1);
}
console.log(JSON.stringify(payload, null, 2));
