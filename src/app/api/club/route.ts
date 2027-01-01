export const dynamic = "force-dynamic";
import { publicFailureMessage } from "@/lib/api-error";

import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { requirePermission } from "@/lib/auth/require-permission";
import { ClubContextError, clubIdForUser } from "@/lib/clubs/actor-club";
import { clockOf, parseClubSettings, type ClubSettings } from "@/lib/clubs/settings";
import { DAILY_JOB_HOUR } from "@/lib/clubs/schedule";
import { assertModulesTurningOn, PLAN_MODULE_KEYS, planLimitResponse } from "@/lib/clubs/plan-limits";
import { loadEffectivePlan, planExpiryNotice, trialIndicatorLabel } from "@/lib/clubs/effective-plan";

const OCCUPANCY_SCRIPT = "scripts/add-court-occupancy-hours.sql";
const SHARE_SCRIPT = "scripts/add-club-share-flyer.sql";

const COLUMNS = `
  id, name, short_name, logo_url, share_background_url, reservation_contact, primary_color, accent_color, on_primary_color,
  timezone, open_time, close_time, occupancy_start_time, occupancy_end_time,
  slot_duration_minutes, overnight_slot, fixed_weekdays,
  class_player_limit, registration_discount_percent,
  module_reservations, module_classes, module_tournaments, module_packs, module_buffet,
  auto_daily_closure, daily_closure_hour, auto_reservation_week,
  reservation_week_weekday, reservation_week_hour
`;

function mentionsColumn(error: { message?: string } | null, pattern: RegExp): boolean {
  if (!error) return false;
  return pattern.test(error.message ?? "");
}

function missingOccupancyColumn(error: { message?: string } | null): boolean {
  return mentionsColumn(error, /occupancy_(start|end)_time/i);
}

function missingShareColumn(error: { message?: string } | null): boolean {
  return mentionsColumn(error, /share_background_url|reservation_contact/i);
}

function withoutColumns(columns: string, names: string[]): string {
  return names.reduce((current, name) => current.replace(new RegExp(`${name},\\s*`), ""), columns);
}

async function withTrialLabel(service: ReturnType<typeof createServiceClient>, clubId: number, settings: ClubSettings) {
  try {
    const plan = await loadEffectivePlan(service, clubId);
    return { ...settings, trial_label: trialIndicatorLabel(plan), plan_notice: planExpiryNotice(plan) };
  } catch {
    return { ...settings, trial_label: null, plan_notice: null };
  }
}

function httpError(error: unknown): NextResponse | null {
  if (error instanceof ClubContextError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  return null;
}

async function loadClubRow(service: ReturnType<typeof createServiceClient>, clubId: number) {
  const attempts = [
    COLUMNS,
    withoutColumns(COLUMNS, ["share_background_url", "reservation_contact"]),
    withoutColumns(COLUMNS, ["share_background_url", "reservation_contact", "occupancy_start_time", "occupancy_end_time"]),
  ];
  let last: { message: string } | null = null;
  for (const columns of attempts) {
    const loaded = await service.from("clubs").select(columns).eq("id", clubId).maybeSingle();
    if (!loaded.error) return loaded;
    last = loaded.error;
    if (!missingShareColumn(loaded.error) && !missingOccupancyColumn(loaded.error)) return loaded;
  }
  return { data: null, error: last };
}

async function saveClubRow(
  service: ReturnType<typeof createServiceClient>,
  clubId: number,
  value: Omit<ClubSettings, "id">,
): Promise<{ data: Record<string, unknown> | null; error: string | null } | { missing: "share" | "occupancy" }> {
  const stamp = new Date().toISOString();
  const first = await service.from("clubs").update({ ...value, updated_at: stamp }).eq("id", clubId).select(COLUMNS).maybeSingle();
  if (!first.error) return { data: first.data as Record<string, unknown>, error: null };
  if (missingShareColumn(first.error)) {
    const { share_background_url, reservation_contact, ...rest } = value;
    if (share_background_url || reservation_contact) return { missing: "share" };
    const columns = withoutColumns(COLUMNS, ["share_background_url", "reservation_contact"]);
    const second = await service.from("clubs").update({ ...rest, updated_at: stamp }).eq("id", clubId).select(columns).maybeSingle();
    if (second.error && missingOccupancyColumn(second.error)) return { missing: "occupancy" };
    if (second.error) return { data: null, error: second.error.message };
    return { data: second.data as unknown as Record<string, unknown>, error: null };
  }
  if (missingOccupancyColumn(first.error)) return { missing: "occupancy" };
  return { data: null, error: first.error.message };
}

function toSettings(row: Record<string, unknown>): ClubSettings {
  return {
    id: Number(row.id),
    name: String(row.name),
    short_name: String(row.short_name),
    logo_url: row.logo_url == null ? null : String(row.logo_url),
    share_background_url: row.share_background_url == null || row.share_background_url === "" ? null : String(row.share_background_url),
    reservation_contact: row.reservation_contact == null || String(row.reservation_contact).trim() === "" ? null : String(row.reservation_contact).trim(),
    primary_color: String(row.primary_color),
    accent_color: String(row.accent_color),
    on_primary_color: String(row.on_primary_color),
    timezone: String(row.timezone),
    open_time: clockOf(row.open_time),
    close_time: clockOf(row.close_time),
    occupancy_start_time: clockOf(row.occupancy_start_time) || clockOf(row.open_time),
    occupancy_end_time: clockOf(row.occupancy_end_time) || clockOf(row.close_time),
    slot_duration_minutes: Number(row.slot_duration_minutes),
    overnight_slot: Boolean(row.overnight_slot),
    fixed_weekdays: Array.isArray(row.fixed_weekdays) ? row.fixed_weekdays.map(Number) : [],
    class_player_limit: Number(row.class_player_limit),
    registration_discount_percent: Number(row.registration_discount_percent),
    module_reservations: Boolean(row.module_reservations),
    module_classes: Boolean(row.module_classes),
    module_tournaments: Boolean(row.module_tournaments),
    module_packs: Boolean(row.module_packs),
    module_buffet: Boolean(row.module_buffet),
    auto_daily_closure: Boolean(row.auto_daily_closure),
    daily_closure_hour: DAILY_JOB_HOUR,
    auto_reservation_week: Boolean(row.auto_reservation_week),
    reservation_week_weekday: Number(row.reservation_week_weekday),
    reservation_week_hour: Number(row.reservation_week_hour),
  };
}

export async function GET() {
  try {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const service = createServiceClient();
    const clubId = await clubIdForUser(service, user.id);
    const loaded = await loadClubRow(service, clubId);
    if (loaded.error) return NextResponse.json({ error: publicFailureMessage(loaded.error) }, { status: 500 });
    if (!loaded.data) return NextResponse.json({ error: "No se encontró el complejo" }, { status: 404 });
    return NextResponse.json(await withTrialLabel(service, clubId, toSettings(loaded.data as unknown as Record<string, unknown>)));
  } catch (error) {
    return httpError(error) ?? NextResponse.json(
      { error: publicFailureMessage(error) },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requirePermission("users.manage");
    if (!auth.ok) return auth.response;

    const parsed = parseClubSettings(await request.json().catch(() => null));
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

    const service = createServiceClient();
    const clubId = await clubIdForUser(service, auth.userId);
    const current = await service.from("clubs").select(PLAN_MODULE_KEYS.join(", ")).eq("id", clubId).maybeSingle();
    if (current.error) return NextResponse.json({ error: publicFailureMessage(current.error) }, { status: 500 });
    if (!current.data) return NextResponse.json({ error: "No se encontró el complejo" }, { status: 404 });
    await assertModulesTurningOn(
      service,
      clubId,
      current.data as unknown as Record<(typeof PLAN_MODULE_KEYS)[number], boolean>,
      parsed.value,
    );
    const saved = await saveClubRow(service, clubId, parsed.value);
    if ("missing" in saved) {
      const script = saved.missing === "share" ? SHARE_SCRIPT : OCCUPANCY_SCRIPT;
      return NextResponse.json({ error: `Falta aplicar ${script}` }, { status: 503 });
    }
    if (saved.error) return NextResponse.json({ error: saved.error }, { status: 500 });
    if (!saved.data) return NextResponse.json({ error: "No se encontró el complejo" }, { status: 404 });
    return NextResponse.json(toSettings(saved.data));
  } catch (error) {
    return planLimitResponse(error) ?? httpError(error) ?? NextResponse.json(
      { error: publicFailureMessage(error) },
      { status: 500 }
    );
  }
}
