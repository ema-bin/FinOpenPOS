import { createServiceClient } from "@/lib/supabase/service";
import { loadClubAccountContextById } from "@/lib/player-accounts/club-settings";
import {
  bookingCancelledCopy,
  bookingReminderCopy,
  bookingReminderId,
  bookingReservedCopy,
  fixedBookingCancelledCopy,
  fixedBookingCreatedCopy,
  minutesUntilBooking,
  shouldSendBookingReminder,
  todayInTimeZone,
  addDaysIso,
} from "./booking-copy";
import { pushLog } from "./log";
import { channelAllowedForPreference } from "./preferences";
import { sendNotification } from "./service";
import { hasPushNotificationDelivery } from "./store";
import { vapidConfigured } from "./vapid";

export type BookingSlotSnapshot = {
  slotId: number;
  clubId: number;
  playerId: number | null;
  date: string;
  startTime: string;
  endTime: string;
  courtName: string;
  reserved: boolean;
  fixedBookingId: number | null;
};

function one<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

async function linkedUserId(clubId: number, playerId: number): Promise<string | null> {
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

async function clubNoticeContext(clubId: number): Promise<{ clubName: string; timeZone: string }> {
  const service = createServiceClient();
  const [club, clubRow] = await Promise.all([
    loadClubAccountContextById(clubId),
    service.from("clubs").select("timezone").eq("id", clubId).maybeSingle(),
  ]);
  return {
    clubName: club.name,
    timeZone: clubRow.data?.timezone ? String(clubRow.data.timezone) : "America/Argentina/Buenos_Aires",
  };
}

export async function loadBookingSlot(slotId: number): Promise<BookingSlotSnapshot | null> {
  const service = createServiceClient();
  const { data, error } = await service
    .from("court_slots")
    .select("id, club_id, slot_date, start_time, end_time, reserved_player_id, reservation_status, fixed_booking_id, court:court_id(name)")
    .eq("id", slotId)
    .maybeSingle();
  if (error || !data) return null;
  const court = one(data.court as { name?: string } | { name?: string }[] | null);
  return {
    slotId: Number(data.id),
    clubId: Number(data.club_id),
    playerId: data.reserved_player_id == null ? null : Number(data.reserved_player_id),
    date: String(data.slot_date ?? "").slice(0, 10),
    startTime: String(data.start_time ?? "").slice(0, 5),
    endTime: String(data.end_time ?? "").slice(0, 5),
    courtName: court?.name ? String(court.name) : "Cancha",
    reserved: data.reservation_status === "reserved",
    fixedBookingId: data.fixed_booking_id == null ? null : Number(data.fixed_booking_id),
  };
}

async function sendBookingNotice(input: {
  userId: string;
  title: string;
  body: string;
  tag: string;
  idempotencyKey: string;
  ttlSeconds?: number;
}): Promise<void> {
  if (!channelAllowedForPreference("transactional") || !vapidConfigured()) return;
  try {
    await sendNotification({
      recipientUserId: input.userId,
      type: "booking",
      title: input.title,
      body: input.body,
      url: "/mis-turnos",
      tag: input.tag,
      ttlSeconds: input.ttlSeconds ?? 24 * 3600,
      urgency: "high",
      idempotencyKey: input.idempotencyKey,
    });
  } catch {
    pushLog("booking_send_failed", { key: input.idempotencyKey.slice(0, 40) });
  }
}

/** Nunca tira: un fallo de push no puede deshacer la reserva. */
export async function notifyBookingReserved(input: {
  userId?: string | null;
  clubId: number;
  playerId: number;
  slotId: number;
  date: string;
  startTime: string;
  courtName?: string | null;
  duplicate?: boolean;
}): Promise<void> {
  try {
    if (input.duplicate) return;
    const userId = input.userId || (await linkedUserId(input.clubId, input.playerId));
    if (!userId) return;
    const club = await clubNoticeContext(input.clubId);
    const copy = bookingReservedCopy({
      date: input.date,
      startTime: input.startTime,
      courtName: input.courtName || "Cancha",
      clubName: club.clubName,
      timeZone: club.timeZone,
    });
    await sendBookingNotice({
      userId,
      title: copy.title,
      body: copy.body,
      tag: `pc-booking-${input.slotId}`,
      idempotencyKey: `booking-reserved:${input.slotId}:${input.playerId}:${input.date}:${input.startTime.slice(0, 5)}`,
    });
  } catch {
    pushLog("booking_reserved_skipped", { slot: input.slotId });
  }
}

export async function notifyBookingCancelled(input: {
  userId?: string | null;
  clubId: number;
  playerId: number;
  slotId: number;
  date: string;
  startTime: string;
  courtName?: string | null;
  duplicate?: boolean;
}): Promise<void> {
  try {
    if (input.duplicate) return;
    const userId = input.userId || (await linkedUserId(input.clubId, input.playerId));
    if (!userId) return;
    const club = await clubNoticeContext(input.clubId);
    const copy = bookingCancelledCopy({
      date: input.date,
      startTime: input.startTime,
      courtName: input.courtName || "Cancha",
      clubName: club.clubName,
      timeZone: club.timeZone,
    });
    await sendBookingNotice({
      userId,
      title: copy.title,
      body: copy.body,
      tag: `pc-booking-cancel-${input.slotId}`,
      idempotencyKey: `booking-cancelled:${input.slotId}:${input.playerId}:${input.date}:${input.startTime.slice(0, 5)}`,
    });
  } catch {
    pushLog("booking_cancelled_skipped", { slot: input.slotId });
  }
}

export async function notifyReservedSlot(slotId: number): Promise<void> {
  try {
    const slot = await loadBookingSlot(slotId);
    if (!slot?.reserved || !slot.playerId) return;
    await notifyBookingReserved({
      clubId: slot.clubId,
      playerId: slot.playerId,
      slotId: slot.slotId,
      date: slot.date,
      startTime: slot.startTime,
      courtName: slot.courtName,
    });
  } catch {
    pushLog("booking_reserved_skipped", { slot: slotId });
  }
}

export async function notifyCancelledSnapshot(slot: BookingSlotSnapshot | null): Promise<void> {
  if (!slot?.playerId) return;
  await notifyBookingCancelled({
    clubId: slot.clubId,
    playerId: slot.playerId,
    slotId: slot.slotId,
    date: slot.date,
    startTime: slot.startTime,
    courtName: slot.courtName,
  });
}

export async function notifyPlayerChanged(slotId: number, previous: BookingSlotSnapshot | null): Promise<void> {
  try {
    const next = await loadBookingSlot(slotId);
    if (previous?.playerId && previous.playerId !== next?.playerId) {
      await notifyCancelledSnapshot(previous);
    }
    if (next?.reserved && next.playerId && next.playerId !== previous?.playerId) {
      await notifyReservedSlot(slotId);
    }
  } catch {
    pushLog("booking_player_changed_skipped", { slot: slotId });
  }
}

export async function loadFixedBookingNotice(fixedBookingId: number): Promise<{
  clubId: number;
  playerId: number;
  weekday: number;
  startTime: string;
} | null> {
  const service = createServiceClient();
  const { data } = await service
    .from("court_fixed_bookings")
    .select("id, club_id, player_id, weekday, start_time")
    .eq("id", fixedBookingId)
    .maybeSingle();
  if (!data) return null;
  return {
    clubId: Number(data.club_id),
    playerId: Number(data.player_id),
    weekday: Number(data.weekday),
    startTime: String(data.start_time ?? "").slice(0, 5),
  };
}

export async function notifyFixedBookingCreated(fixedBookingId: number): Promise<void> {
  try {
    const booking = await loadFixedBookingNotice(fixedBookingId);
    if (!booking) return;
    const userId = await linkedUserId(booking.clubId, booking.playerId);
    if (!userId) return;
    const club = await clubNoticeContext(booking.clubId);
    const copy = fixedBookingCreatedCopy({ ...booking, clubName: club.clubName });
    await sendBookingNotice({
      userId,
      title: copy.title,
      body: copy.body,
      tag: `pc-fixed-${fixedBookingId}`,
      idempotencyKey: `fixed-created:${fixedBookingId}`,
    });
  } catch {
    pushLog("fixed_created_skipped", { booking: fixedBookingId });
  }
}

export async function notifyFixedBookingCancelled(booking: {
  id: number;
  clubId: number;
  playerId: number;
  weekday: number;
  startTime: string;
} | null): Promise<void> {
  if (!booking) return;
  try {
    const userId = await linkedUserId(booking.clubId, booking.playerId);
    if (!userId) return;
    const club = await clubNoticeContext(booking.clubId);
    const copy = fixedBookingCancelledCopy({ ...booking, clubName: club.clubName });
    await sendBookingNotice({
      userId,
      title: copy.title,
      body: copy.body,
      tag: `pc-fixed-cancel-${booking.id}`,
      idempotencyKey: `fixed-cancelled:${booking.id}`,
    });
  } catch {
    pushLog("fixed_cancelled_skipped", { booking: booking.id });
  }
}

export async function loadFixedOccurrence(fixedBookingId: number, date: string): Promise<BookingSlotSnapshot | null> {
  const service = createServiceClient();
  const { data } = await service
    .from("court_slots")
    .select("id")
    .eq("fixed_booking_id", fixedBookingId)
    .eq("slot_date", date)
    .eq("reservation_status", "reserved")
    .maybeSingle();
  if (!data?.id) return null;
  return loadBookingSlot(Number(data.id));
}

export async function runBookingReminders(now = new Date()): Promise<{ checked: number; sent: number; skipped: number }> {
  if (!vapidConfigured()) return { checked: 0, sent: 0, skipped: 0 };

  const service = createServiceClient();
  const from = addDaysIso(todayInTimeZone("America/Argentina/Buenos_Aires", now), -1);
  const to = addDaysIso(todayInTimeZone("Pacific/Kiritimati", now), 1);
  const { data: slots, error } = await service
    .from("court_slots")
    .select("id, club_id, slot_date, start_time, reserved_player_id, reservation_status, court:court_id(name)")
    .eq("reservation_status", "reserved")
    .gte("slot_date", from)
    .lte("slot_date", to)
    .not("reserved_player_id", "is", null);
  if (error) throw new Error(error.message);

  const clubIds = Array.from(new Set((slots ?? []).map((row) => Number(row.club_id))));
  const timeZones = new Map<number, string>();
  if (clubIds.length) {
    const { data: clubs } = await service.from("clubs").select("id, timezone").in("id", clubIds);
    for (const club of clubs ?? []) {
      timeZones.set(Number(club.id), club.timezone ? String(club.timezone) : "America/Argentina/Buenos_Aires");
    }
  }

  let sent = 0;
  let skipped = 0;
  for (const row of slots ?? []) {
    const clubId = Number(row.club_id);
    const playerId = Number(row.reserved_player_id);
    const timeZone = timeZones.get(clubId) || "America/Argentina/Buenos_Aires";
    const date = String(row.slot_date ?? "").slice(0, 10);
    const startTime = String(row.start_time ?? "").slice(0, 5);
    const minutes = minutesUntilBooking(date, startTime, timeZone, now);
    if (!shouldSendBookingReminder(minutes)) {
      skipped += 1;
      continue;
    }
    const userId = await linkedUserId(clubId, playerId);
    if (!userId) {
      skipped += 1;
      continue;
    }
    const notificationId = bookingReminderId(Number(row.id), date);
    if (await hasPushNotificationDelivery(userId, notificationId)) {
      skipped += 1;
      continue;
    }
    const club = await clubNoticeContext(clubId);
    const court = one(row.court as { name?: string } | { name?: string }[] | null);
    const copy = bookingReminderCopy({
      date,
      startTime,
      courtName: court?.name ? String(court.name) : "Cancha",
      clubName: club.clubName,
      timeZone,
    });
    await sendBookingNotice({
      userId,
      title: copy.title,
      body: copy.body,
      tag: `pc-booking-reminder-${row.id}`,
      idempotencyKey: notificationId,
      ttlSeconds: 2 * 3600,
    });
    sent += 1;
  }

  return { checked: slots?.length ?? 0, sent, skipped };
}
