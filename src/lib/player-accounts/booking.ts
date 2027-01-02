import { createServiceClient } from "@/lib/supabase/service";
import { loadEffectivePlan } from "@/lib/clubs/effective-plan";
import { readOnlyBlock } from "@/lib/clubs/plan-limits";
import { isCourtReservationsEnabledServer } from "@/lib/court-reservations-flag";
import { getCurrentPlayerForClub } from "./current-player";
import { loadClubAccountContext, loadClubAccountContextById } from "./club-settings";
import { onlineBookingEnabled, onlineCancellationEnabled } from "./flags";
import { PlayerAccountError } from "./types";
import { bookingPublicMessage } from "./booking-messages";
import { recordPlayerBookingAudit } from "./audit";
import { notifyBookingCancelled, notifyBookingReserved } from "@/lib/push/booking-events";
import { isInCurrentOrNextReservationWeek } from "@/lib/court-reservation-rules";

export { bookingPublicMessage };

type BookingRpcResult = {
  ok: boolean;
  duplicate: boolean;
  slot_id: number;
  player_id: number;
  court_id?: number;
  court_name?: string;
  slot_date?: string;
  start_time?: string;
  end_time?: string;
};

const MIN_WEB_CANCEL_NOTICE_MINUTES = 24 * 60;

async function clubBookingRules(clubId: number) {
  const service = createServiceClient();
  const { data, error } = await service
    .from("club_whatsapp_settings")
    .select("min_booking_notice_minutes, min_cancel_notice_minutes, max_future_bookings")
    .eq("club_id", clubId)
    .maybeSingle();
  if (error || !data) {
    return { minNotice: 30, minCancelNotice: MIN_WEB_CANCEL_NOTICE_MINUTES, maxFuture: 3 as number | null };
  }
  const configuredCancel = Number.isFinite(Number(data.min_cancel_notice_minutes))
    ? Number(data.min_cancel_notice_minutes)
    : MIN_WEB_CANCEL_NOTICE_MINUTES;
  return {
    minNotice: Number.isFinite(Number(data.min_booking_notice_minutes)) ? Number(data.min_booking_notice_minutes) : 30,
    minCancelNotice: Math.max(configuredCancel, MIN_WEB_CANCEL_NOTICE_MINUTES),
    maxFuture: data.max_future_bookings == null ? null : Number(data.max_future_bookings),
  };
}

/** Calcula cuántos minutos faltan para un turno (slot_date + start_time) en la zona horaria del club. */
function minutesUntilSlot(slotDate: string, startTime: string, timeZone: string, now = new Date()): number {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  const nowLocalMs = Date.UTC(
    Number(get("year")),
    Number(get("month")) - 1,
    Number(get("day")),
    Number(get("hour")),
    Number(get("minute")),
  );
  const [y, m, d] = slotDate.slice(0, 10).split("-").map(Number);
  const [hh, mm] = startTime.slice(0, 5).split(":").map(Number);
  const slotLocalMs = Date.UTC(y, (m || 1) - 1, d || 1, hh || 0, mm || 0);
  return Math.floor((slotLocalMs - nowLocalMs) / 60_000);
}

async function courtName(courtId: number | null | undefined) {
  if (!courtId) return null;
  const service = createServiceClient();
  const { data } = await service.from("courts").select("name").eq("id", courtId).maybeSingle();
  return data?.name ? String(data.name) : null;
}

function rpcFailure(error: { code?: string; message?: string }, missingFn: string, fallback: string) {
  const raw = error.message ?? "";
  if (error.code === "42883" || new RegExp(`${missingFn}|schema cache`, "i").test(raw)) {
    throw new PlayerAccountError("Falta aplicar el script de reservas online.", 503, "schema_missing");
  }
  const marker = raw.indexOf("RESERVATION:");
  const code = marker >= 0 ? raw.slice(marker + "RESERVATION:".length).split("\n")[0].trim() : "";
  throw new PlayerAccountError(bookingPublicMessage(code || raw) || fallback, 409, code || "booking_failed");
}

export async function clubOnlineBookingState(slug: string) {
  const club = await loadClubAccountContext(slug);
  const service = createServiceClient();
  const { data: clubRow } = await service.from("clubs").select("module_reservations").eq("id", club.clubId).maybeSingle();
  const reservationsOn = isCourtReservationsEnabledServer() && clubRow?.module_reservations !== false;
  return {
    ...club,
    onlineBooking: onlineBookingEnabled(club.slug, club.settings) && reservationsOn,
    onlineCancellation: onlineCancellationEnabled(club.slug, club.settings) && reservationsOn,
  };
}

export async function confirmPlayerBooking(input: {
  userId: string;
  slug: string;
  slotId: number;
  startTime: string;
  endTime: string;
  pricePerPlayer?: number | null;
  confirmationKey: string;
}) {
  const club = await clubOnlineBookingState(input.slug);
  if (!club.onlineBooking) throw new PlayerAccountError("Este complejo todavía no acepta reservas online.", 403, "booking_disabled");

  const player = await getCurrentPlayerForClub(input.userId, club.clubId);
  if (!player) throw new PlayerAccountError("Primero tenés que vincular tu ficha en este complejo.", 409, "not_linked");

  const service = createServiceClient();
  const plan = await loadEffectivePlan(service, club.clubId);
  const locked = readOnlyBlock(plan);
  if (locked) throw new PlayerAccountError("Este complejo no puede tomar reservas ahora.", 403, "plan_locked");

  const rules = await clubBookingRules(club.clubId);
  const { data, error } = await service.rpc("player_confirm_court_reservation", {
    p_confirmation_key: input.confirmationKey,
    p_user_id: input.userId,
    p_club_id: club.clubId,
    p_slot_id: input.slotId,
    p_player_id: player.playerId,
    p_expected_start: input.startTime.length === 5 ? `${input.startTime}:00` : input.startTime,
    p_expected_end: input.endTime.length === 5 ? `${input.endTime}:00` : input.endTime,
    p_expected_price: input.pricePerPlayer ?? null,
    p_max_future: rules.maxFuture,
    p_min_notice_minutes: rules.minNotice,
  });
  if (error) rpcFailure(error, "player_confirm_court_reservation", "No pudimos reservar el turno.");
  const result = data as BookingRpcResult;
  const reservedCourtName = await courtName(result.court_id);
  await recordPlayerBookingAudit({
    userId: input.userId,
    clubId: club.clubId,
    playerId: player.playerId,
    action: "booking_reserved",
    slotId: Number(result.slot_id),
    date: String(result.slot_date ?? ""),
    startTime: String(result.start_time ?? input.startTime),
    endTime: String(result.end_time ?? input.endTime),
    courtId: result.court_id == null ? null : Number(result.court_id),
    courtName: reservedCourtName,
    channel: "web",
    duplicate: Boolean(result.duplicate),
  });
  await notifyBookingReserved({
    userId: input.userId,
    clubId: club.clubId,
    playerId: player.playerId,
    slotId: Number(result.slot_id),
    date: String(result.slot_date ?? ""),
    startTime: String(result.start_time ?? input.startTime),
    courtName: reservedCourtName,
    duplicate: Boolean(result.duplicate),
  });
  return result;
}

export async function cancelPlayerBooking(input: {
  userId: string;
  clubId: number;
  slotId: number;
  confirmationKey: string;
}) {
  const club = await loadClubAccountContextById(input.clubId);
  const service = createServiceClient();
  const { data: clubRow } = await service.from("clubs").select("module_reservations").eq("id", club.clubId).maybeSingle();
  const enabled =
    onlineCancellationEnabled(club.slug, club.settings) &&
    isCourtReservationsEnabledServer() &&
    clubRow?.module_reservations !== false;
  if (!enabled) throw new PlayerAccountError("Este complejo todavía no acepta cancelaciones online.", 403, "cancel_disabled");

  const player = await getCurrentPlayerForClub(input.userId, club.clubId);
  if (!player) throw new PlayerAccountError("Primero tenés que vincular tu ficha en este complejo.", 409, "not_linked");

  const { data: slotRow } = await service
    .from("court_slots")
    .select("reservation_source, slot_date")
    .eq("id", input.slotId)
    .eq("club_id", club.clubId)
    .maybeSingle();
  if (slotRow?.reservation_source === "fixed") {
    const { data: clubTime } = await service.from("clubs").select("timezone").eq("id", club.clubId).maybeSingle();
    const timeZone = clubTime?.timezone || "America/Argentina/Buenos_Aires";
    const today = new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date());
    const slotDate = String(slotRow.slot_date ?? "").slice(0, 10);
    if (!isInCurrentOrNextReservationWeek(slotDate, today)) {
      throw new PlayerAccountError(
        "Solo se puede cancelar el día ya generado de esta semana o de la siguiente. Para las demás semanas, avisale al complejo.",
        409,
        "fixed_week_not_cancellable"
      );
    }
  } else if (slotRow && slotRow.reservation_source !== "manual") {
    throw new PlayerAccountError("Esa reserva no se puede cancelar desde acá.", 409, "not_cancellable");
  }

  const rules = await clubBookingRules(club.clubId);
  const { data, error } = await service.rpc("player_cancel_court_reservation", {
    p_confirmation_key: input.confirmationKey,
    p_user_id: input.userId,
    p_club_id: club.clubId,
    p_slot_id: input.slotId,
    p_player_id: player.playerId,
    p_min_notice_minutes: rules.minCancelNotice,
  });
  if (error) rpcFailure(error, "player_cancel_court_reservation", "No pudimos cancelar el turno.");
  const result = data as BookingRpcResult;
  await recordPlayerBookingAudit({
    userId: input.userId,
    clubId: club.clubId,
    playerId: player.playerId,
    action: "booking_cancelled",
    slotId: Number(result.slot_id),
    date: String(result.slot_date ?? ""),
    startTime: String(result.start_time ?? ""),
    endTime: String(result.end_time ?? ""),
    courtId: result.court_id == null ? null : Number(result.court_id),
    courtName: result.court_name ?? (await courtName(result.court_id)),
    channel: "web",
    duplicate: Boolean(result.duplicate),
  });
  await notifyBookingCancelled({
    userId: input.userId,
    clubId: club.clubId,
    playerId: player.playerId,
    slotId: Number(result.slot_id),
    date: String(result.slot_date ?? ""),
    startTime: String(result.start_time ?? ""),
    courtName: result.court_name ?? (await courtName(result.court_id)),
    duplicate: Boolean(result.duplicate),
  });
  return { ...result, releasedFixedDay: slotRow?.reservation_source === "fixed" };
}

export async function linkedAccountForPlayer(clubId: number, playerId: number) {
  const service = createServiceClient();
  const { data } = await service
    .from("player_account_links")
    .select("user_id")
    .eq("club_id", clubId)
    .eq("player_id", playerId)
    .eq("status", "ACTIVE")
    .maybeSingle();
  return data?.user_id ? String(data.user_id) : null;
}

export type PlayerFixedBooking = {
  id: number;
  clubId: number;
  clubName: string;
  clubSlug: string | null;
  clubWhatsapp: string | null;
  weekday: number;
  startTime: string;
  endTime: string;
  courtName: string;
  nextDate: string | null;
};

async function loadClubFixedBookingsForPlayer(input: {
  clubId: number;
  playerId: number;
  timeZone: string;
  clubName: string;
  clubSlug: string | null;
  clubWhatsapp: string | null;
}): Promise<PlayerFixedBooking[]> {
  const service = createServiceClient();
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: input.timeZone }).format(new Date());

  const { data: rules, error } = await service
    .from("court_fixed_bookings")
    .select("id, weekday, start_time, end_time, court:court_id(name)")
    .eq("club_id", input.clubId)
    .eq("player_id", input.playerId)
    .eq("is_active", true)
    .or(`valid_until.is.null,valid_until.gte.${today}`)
    .order("weekday", { ascending: true })
    .order("start_time", { ascending: true });
  if (error) throw new PlayerAccountError("No pudimos leer tus turnos fijos.", 500, "fixed_bookings_read_failed");
  if (!rules?.length) return [];

  const { data: slots, error: slotsError } = await service
    .from("court_slots")
    .select("fixed_booking_id, slot_date, start_time")
    .eq("club_id", input.clubId)
    .eq("reserved_player_id", input.playerId)
    .eq("reservation_status", "reserved")
    .in("fixed_booking_id", rules.map((rule) => rule.id))
    .gte("slot_date", today)
    .order("slot_date", { ascending: true });
  if (slotsError) throw new PlayerAccountError("No pudimos leer tus turnos fijos.", 500, "fixed_bookings_read_failed");

  return rules.map((rule) => {
    const court = Array.isArray(rule.court) ? rule.court[0] : (rule.court as { name?: string } | null);
    const next = (slots ?? []).find(
      (slot) =>
        Number(slot.fixed_booking_id) === Number(rule.id) &&
        minutesUntilSlot(String(slot.slot_date), String(slot.start_time), input.timeZone) > 0
    );
    return {
      id: Number(rule.id),
      clubId: input.clubId,
      clubName: input.clubName,
      clubSlug: input.clubSlug,
      clubWhatsapp: input.clubWhatsapp,
      weekday: Number(rule.weekday),
      startTime: String(rule.start_time).slice(0, 5),
      endTime: String(rule.end_time).slice(0, 5),
      courtName: court?.name ?? "Cancha",
      nextDate: next ? String(next.slot_date).slice(0, 10) : null,
    };
  });
}

/** Turnos fijos vigentes de la ficha vinculada en un complejo. */
export async function listPlayerFixedBookings(userId: string, slug: string): Promise<PlayerFixedBooking[]> {
  const club = await loadClubAccountContext(slug);
  if (!club.flags.accounts || !isCourtReservationsEnabledServer()) return [];
  const player = await getCurrentPlayerForClub(userId, club.clubId);
  if (!player) return [];

  const service = createServiceClient();
  const [{ data: clubRow }, { data: page }] = await Promise.all([
    service.from("clubs").select("timezone, module_reservations").eq("id", club.clubId).maybeSingle(),
    service.from("club_public_pages").select("slug, public_name, public_whatsapp").eq("club_id", club.clubId).maybeSingle(),
  ]);
  if (clubRow?.module_reservations === false) return [];
  return loadClubFixedBookingsForPlayer({
    clubId: club.clubId,
    playerId: player.playerId,
    timeZone: clubRow?.timezone || "America/Argentina/Buenos_Aires",
    clubName: page?.public_name ?? club.name,
    clubSlug: page?.slug ?? club.slug,
    clubWhatsapp: page?.public_whatsapp ? String(page.public_whatsapp) : null,
  });
}

/** Todos los turnos fijos vigentes del jugador en sus complejos vinculados. */
export async function listAllPlayerFixedBookings(userId: string): Promise<PlayerFixedBooking[]> {
  if (!isCourtReservationsEnabledServer()) return [];
  const service = createServiceClient();
  const { data: links, error } = await service
    .from("player_account_links")
    .select("player_id, club_id")
    .eq("user_id", userId)
    .eq("status", "ACTIVE");
  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") return [];
    throw new PlayerAccountError("No pudimos leer tus turnos fijos.", 500, "fixed_bookings_read_failed");
  }

  const fixedBookings: PlayerFixedBooking[] = [];
  for (const link of links ?? []) {
    const clubId = Number(link.club_id);
    const [{ data: clubRow }, { data: page }] = await Promise.all([
      service.from("clubs").select("timezone, module_reservations").eq("id", clubId).maybeSingle(),
      service.from("club_public_pages").select("slug, public_name, public_whatsapp").eq("club_id", clubId).maybeSingle(),
    ]);
    if (clubRow?.module_reservations === false) continue;
    const rows = await loadClubFixedBookingsForPlayer({
      clubId,
      playerId: Number(link.player_id),
      timeZone: clubRow?.timezone || "America/Argentina/Buenos_Aires",
      clubName: page?.public_name ?? "Complejo",
      clubSlug: page?.slug ?? null,
      clubWhatsapp: page?.public_whatsapp ? String(page.public_whatsapp) : null,
    });
    fixedBookings.push(...rows);
  }
  return fixedBookings.sort(
    (a, b) => ((a.weekday + 6) % 7) - ((b.weekday + 6) % 7) || a.startTime.localeCompare(b.startTime)
  );
}

export async function listPlayerBookings(userId: string) {
  const service = createServiceClient();
  const { data: links, error } = await service
    .from("player_account_links")
    .select("player_id, club_id")
    .eq("user_id", userId)
    .eq("status", "ACTIVE");
  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") {
      throw new PlayerAccountError("Falta aplicar el script de cuentas de jugadores.", 503, "schema_missing");
    }
    throw new PlayerAccountError("No pudimos leer tus turnos.", 500, "bookings_read_failed");
  }

  const bookings = [];
  for (const link of links ?? []) {
    const club = await loadClubAccountContextById(Number(link.club_id));
    const { data: clubRow } = await service.from("clubs").select("timezone, module_reservations").eq("id", link.club_id).maybeSingle();
    const timeZone = clubRow?.timezone || "America/Argentina/Buenos_Aires";
    const today = new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date());
    const canCancelClub =
      onlineCancellationEnabled(club.slug, club.settings) &&
      isCourtReservationsEnabledServer() &&
      clubRow?.module_reservations !== false;
    const rules = await clubBookingRules(Number(link.club_id));
    const { data: slots, error: slotsError } = await service
      .from("court_slots")
      .select("id, slot_date, start_time, end_time, reservation_channel, reservation_source, court:court_id(name)")
      .eq("club_id", link.club_id)
      .eq("reserved_player_id", link.player_id)
      .eq("reservation_status", "reserved")
      .gte("slot_date", today)
      .order("slot_date", { ascending: true })
      .limit(40);
    if (slotsError) throw new PlayerAccountError("No pudimos leer tus turnos.", 500, "bookings_read_failed");
    const { data: page } = await service
      .from("club_public_pages")
      .select("slug, public_name, public_whatsapp")
      .eq("club_id", link.club_id)
      .maybeSingle();
    for (const slot of slots ?? []) {
      const court = Array.isArray(slot.court) ? slot.court[0] : slot.court;
      const channel = slot.reservation_channel ? String(slot.reservation_channel) : null;
      const date = String(slot.slot_date).slice(0, 10);
      const startTime = String(slot.start_time).slice(0, 5);
      const endTime = String(slot.end_time).slice(0, 5);
      const isFixed = slot.reservation_source === "fixed";
      if (isFixed && !isInCurrentOrNextReservationWeek(date, today)) continue;
      const canCancel = canCancelClub && (slot.reservation_source === "manual" || isFixed);
      const minutesLeft = minutesUntilSlot(date, startTime, timeZone);
      bookings.push({
        slotId: Number(slot.id),
        clubId: Number(link.club_id),
        date,
        startTime,
        endTime,
        courtName: court?.name ?? "Cancha",
        clubName: page?.public_name ?? "Complejo",
        clubSlug: page?.slug ?? null,
        clubWhatsapp: page?.public_whatsapp ? String(page.public_whatsapp) : null,
        channel,
        isFixed,
        canCancel,
        canCancelNow: canCancel && minutesLeft >= rules.minCancelNotice,
        minCancelNoticeMinutes: rules.minCancelNotice,
      });
    }
  }
  return bookings.sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`));
}
