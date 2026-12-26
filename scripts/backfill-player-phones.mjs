/**
 * Backfill seguro de players.phone_e164.
 * Por defecto corre en seco. No fusiona fichas. No toca el teléfono original.
 *
 *   node scripts/backfill-player-phones.mjs
 *   node scripts/backfill-player-phones.mjs --apply --limit=200
 */
import { createClient } from "@supabase/supabase-js";
import { parsePhoneNumberFromString } from "libphonenumber-js";

const apply = process.argv.includes("--apply");
const limitArg = process.argv.find((arg) => arg.startsWith("--limit="));
const limit = limitArg ? Number(limitArg.split("=")[1]) : 500;

if (process.env.NODE_ENV === "production" && apply) {
  console.error("No ejecutar --apply en producción desde este script.");
  process.exit(1);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

function digits(value) {
  return String(value ?? "").replace(/\D/g, "");
}

function normalize(raw) {
  const original = raw == null ? "" : String(raw).trim();
  if (!original) return { e164: null, status: "missing" };
  const direct = parsePhoneNumberFromString(original, "AR");
  if (direct?.isValid()) return { e164: direct.number, status: "valid" };
  const candidates = new Set();
  const d = digits(original);
  for (const candidate of [original, d, `+54${d}`, `+549${d}`]) {
    const parsed = parsePhoneNumberFromString(candidate, "AR");
    if (parsed?.isValid()) candidates.add(parsed.number);
  }
  if (candidates.size === 1) return { e164: [...candidates][0], status: "valid" };
  if (candidates.size > 1) return { e164: null, status: "ambiguous" };
  return { e164: null, status: "invalid" };
}

const supabase = createClient(url, key, { auth: { persistSession: false } });
const { data, error } = await supabase.from("players").select("id, club_id, phone, phone_e164").limit(limit);
if (error) {
  console.error(error.message);
  process.exit(1);
}

const report = { total: data.length, valid: 0, invalid: 0, missing: 0, ambiguous: 0, duplicatesInClub: 0 };
const seen = new Map();

for (const player of data) {
  const normalized = normalize(player.phone);
  report[normalized.status] += 1;
  if (normalized.e164) {
    const keyName = `${player.club_id}:${normalized.e164}`;
    seen.set(keyName, (seen.get(keyName) ?? 0) + 1);
  }
  if (apply) {
    await supabase.from("players").update({ phone_e164: normalized.e164, phone_norm_status: normalized.status }).eq("id", player.id);
  }
}

report.duplicatesInClub = [...seen.values()].filter((count) => count > 1).length;
console.log(JSON.stringify({ apply, report }, null, 2));
