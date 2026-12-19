import { addDaysIso } from "@/lib/class-time";
import { slotStartsAt, type AvailabilitySlot } from "@/lib/court-availability";
import { clubLocalClock, freeSlotsStart } from "@/lib/free-slots-message";
import type { BookingDesk, ClubBookingSettings, PlayerBooking } from "@/lib/whatsapp-cloud/booking-desk";
import { COPY } from "@/lib/whatsapp-cloud/conversation/copy";
import { formatLongDate, formatShortDate, parseSpokenDate } from "@/lib/whatsapp-cloud/conversation/dates";
import { resolvePlayerInClub } from "@/lib/whatsapp-cloud/conversation/resolve-club";
import { normalizeSearchText, truncate } from "@/lib/whatsapp-cloud/conversation/text";
import type { EngineInput } from "@/lib/whatsapp-cloud/conversation/engine";
import type {
  ConversationContext,
  ConversationState,
  FlowOption,
  OutboundReply,
  PlayerMatch,
} from "@/lib/whatsapp-cloud/conversation/types";
import { waIdToE164 } from "@/lib/whatsapp-cloud/phone";

const DAY_SLOT_LIMIT = 200;
const LIST_MAX_ROWS = 10;
const BODY_MAX = 1024;
const TEXT_MAX = 4096;

/** Mismo día del club que el mensaje de turnos libres de Reservas. */
function clubDay(settings: ClubBookingSettings, now: Date): string {
  const clock = clubLocalClock(now, settings.timeZone);
  return freeSlotsStart({
    date: clock.date,
    hour: clock.hour,
    minute: clock.minute,
    openTime: settings.openTime,
    closeTime: settings.closeTime,
    overnight: settings.overnight,
  }).date;
}

export type BookingTurn = {
  context: ConversationContext;
  input: EngineInput;
  outcome: string;
  replies: OutboundReply[];
  say(body: string): void;
  setState(state: ConversationState, patch?: Partial<ConversationContext>): void;
  players(): Promise<PlayerMatch[]>;
  newNonce(): string;
};

function money(value: number): string {
  return `$${Math.round(value).toLocaleString("es-AR")}`;
}

function hoursLabel(minutes: number): string {
  if (minutes % 60 === 0) {
    const hours = minutes / 60;
    return hours === 1 ? "1 hora" : `${hours} horas`;
  }
  return `${minutes} minutos`;
}

function offer(
  turn: BookingTurn,
  state: ConversationState,
  intro: string,
  options: FlowOption[],
  flow: ConversationContext["flow"],
  outcome: string
) {
  const nonce = turn.newNonce();
  const shown = options.slice(0, 10);
  turn.setState(state, { flow: { ...flow, nonce, options: shown } });
  if (shown.length <= 3 && shown.every((option) => option.label.length <= 20)) {
    turn.replies.push({
      kind: "buttons",
      body: truncate(intro, BODY_MAX),
      buttons: shown.map((option) => ({ id: `${nonce}|${option.id}`, title: option.label })),
    });
  } else {
    const lines = shown.map((option, index) => `${index + 1}. ${option.label}`);
    turn.replies.push({
      kind: "list",
      body: truncate([intro, lines.join("\n"), COPY.pickHint].join("\n\n"), BODY_MAX),
      buttonLabel: COPY.listButton,
      rows: shown.map((option) => ({
        id: `${nonce}|${option.id}`,
        title: truncate(option.label, 24),
        description: option.description ? truncate(option.description, 72) : undefined,
      })),
    });
  }
  turn.outcome = outcome;
}

export async function showMainMenu(turn: BookingTurn, desk: BookingDesk, clubName: string, firstName: string | null) {
  const clubId = turn.context.activeClubId;
  const settings = clubId != null ? await desk.settings(clubId) : null;
  const options: FlowOption[] = [];
  if (settings?.bookingsEnabled) options.push({ id: "book", label: COPY.bookAction });
  else if (settings?.availabilityEnabled) options.push({ id: "availability", label: COPY.seeAvailability });
  if (settings?.myBookingsEnabled) options.push({ id: "mine", label: COPY.myBookings });
  options.push({ id: "more", label: COPY.moreOptions });
  offer(turn, "MAIN_MENU", COPY.mainMenu(clubName, firstName), options, {}, "main_menu");
}

async function showMore(turn: BookingTurn) {
  offer(
    turn,
    "MAIN_MENU",
    "Más opciones",
    [
      { id: "change", label: COPY.changeClubButton },
      { id: "contact", label: COPY.contactClub },
      { id: "menu", label: COPY.backMenu },
    ],
    {},
    "more_options"
  );
}

async function requireSettings(turn: BookingTurn, desk: BookingDesk): Promise<ClubBookingSettings | null> {
  const clubId = turn.context.activeClubId;
  if (clubId == null) return null;
  const settings = await desk.settings(clubId);
  if (!settings) {
    turn.say(COPY.clubUnavailable);
    turn.outcome = "club_unavailable";
  }
  return settings;
}

export async function startDateAsk(turn: BookingTurn, desk: BookingDesk, intent: "availability" | "book") {
  const settings = await requireSettings(turn, desk);
  if (!settings) return;
  if (intent === "book" && !settings.bookingsEnabled) {
    turn.say(COPY.bookingsOff);
    await showMainMenu(turn, desk, settings.publicName, null);
    return;
  }
  if (!settings.availabilityEnabled) {
    turn.say(COPY.noEligible);
    turn.outcome = "availability_off";
    return;
  }
  offer(
    turn,
    "AWAITING_BOOKING_DATE",
    COPY.askDay,
    [
      { id: "today", label: COPY.today },
      { id: "tomorrow", label: COPY.tomorrow },
      { id: "other", label: COPY.otherDay },
    ],
    { intent },
    "ask_date"
  );
}

async function showGeneratedDates(turn: BookingTurn, desk: BookingDesk, settings: ClubBookingSettings) {
  const today = clubDay(settings, turn.input.now);
  const dates = (await desk.generatedDates(settings.clubId, today, 8)).filter((date) => date >= today);
  if (!dates.length) {
    turn.setState("AWAITING_CUSTOM_DATE", { flow: { ...turn.context.flow, intent: turn.context.flow.intent } });
    turn.say(`${COPY.noSchedule("los próximos días")}\n\n${COPY.askCustomDay}`);
    turn.outcome = "no_generated_dates";
    return;
  }
  offer(
    turn,
    "AWAITING_CUSTOM_DATE",
    COPY.askCustomDay,
    dates.map((date) => ({ id: `date:${date}`, label: formatShortDate(date), date })),
    { intent: turn.context.flow.intent },
    "custom_date"
  );
}

function contactLink(settings: ClubBookingSettings, text: string): string | null {
  const raw = settings.adminWhatsappPhone || settings.reservationContact;
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 8) return null;
  const phone = digits.startsWith("54") ? digits : digits.length === 10 ? `549${digits}` : digits;
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}

async function sayContact(turn: BookingTurn, settings: ClubBookingSettings, text: string) {
  const link = contactLink(settings, text);
  if (link) turn.say(`${COPY.contactIntro}\n${link}`);
  else if (settings.reservationContact) turn.say(`${COPY.contactIntro}\n${settings.reservationContact}`);
  else turn.say(COPY.contactMissing);
}

function offerDay(turn: BookingTurn, intro: string, options: FlowOption[], flow: ConversationContext["flow"]) {
  const nonce = turn.newNonce();
  turn.setState("AWAITING_TIME_SLOT", { flow: { ...flow, nonce, options } });
  const lines = options.map((option, index) => `${index + 1}. ${option.label}`);
  if (options.length <= LIST_MAX_ROWS) {
    turn.replies.push({
      kind: "list",
      body: truncate([intro, lines.join("\n"), COPY.pickHint].join("\n\n"), BODY_MAX),
      buttonLabel: COPY.listButton,
      rows: options.map((option) => ({
        id: `${nonce}|${option.id}`,
        title: truncate(option.label, 24),
        description: option.description ? truncate(option.description, 72) : undefined,
      })),
    });
  } else {
    turn.replies.push({
      kind: "text",
      body: truncate([intro, lines.join("\n"), COPY.pickNumber].join("\n\n"), TEXT_MAX),
    });
  }
  turn.outcome = "availability";
}

async function showDay(turn: BookingTurn, desk: BookingDesk, settings: ClubBookingSettings, date: string) {
  const result = await desk.availability({
    clubId: settings.clubId,
    date,
    now: turn.input.now,
    offset: 0,
    limit: DAY_SLOT_LIMIT,
  });
  const label = formatLongDate(date);
  const intent = turn.context.flow.intent ?? "availability";

  if (result.status === "SCHEDULE_NOT_GENERATED") {
    await sayContact(
      turn,
      settings,
      `Hola, quisiera consultar disponibilidad para el ${label}, ya que todavía no figura habilitado en PadelCentral.`
    );
    offer(
      turn,
      "VIEWING_AVAILABILITY",
      COPY.noSchedule(label),
      [
        { id: "contact", label: COPY.contactClub },
        { id: "other", label: COPY.chooseOtherDate },
        { id: "menu", label: COPY.backMenu },
      ],
      { intent, date },
      "schedule_missing"
    );
    return;
  }
  if (result.status === "CLOSED") {
    turn.say(COPY.closedDay(label));
    await startDateAsk(turn, desk, intent);
    return;
  }
  if (result.status === "FULLY_BOOKED" || result.status === "NO_ELIGIBLE_SLOTS") {
    offer(
      turn,
      "VIEWING_AVAILABILITY",
      result.status === "FULLY_BOOKED" ? COPY.fullyBooked : COPY.noEligible,
      [
        { id: "other", label: COPY.searchOtherDay },
        { id: "change", label: COPY.changeClubButton },
        { id: "menu", label: COPY.backMenu },
      ],
      { intent, date },
      result.status === "FULLY_BOOKED" ? "fully_booked" : "no_eligible"
    );
    return;
  }

  const options: FlowOption[] = groupByStart(result.slots).map((group) => {
    const prices = new Set(group.slots.map((slot) => slot.pricePerPlayer));
    const price = prices.size === 1 ? group.slots[0].pricePerPlayer : null;
    return {
      id: `time:${group.startTime}`,
      label: `${group.startTime} | ${group.slots.map((slot) => slot.courtName).join(", ")}`,
      description: settings.showPrices && price != null ? `${money(price)} por jugador` : undefined,
      date,
    };
  });
  options.push({ id: "other", label: COPY.otherDay });

  const bookable = intent === "book" && settings.bookingsEnabled;
  offerDay(
    turn,
    `${COPY.availabilityIntro(settings.publicName, label)}\n\n${bookable ? COPY.pickSlot : "Estos horarios son para consultar. Para reservar, contactá a la administración."}`,
    options,
    { intent, date }
  );
}

function groupByStart(slots: AvailabilitySlot[]): Array<{ startTime: string; slots: AvailabilitySlot[] }> {
  const groups: Array<{ startTime: string; slots: AvailabilitySlot[] }> = [];
  for (const slot of slots) {
    const last = groups[groups.length - 1];
    if (last?.startTime === slot.startTime) last.slots.push(slot);
    else groups.push({ startTime: slot.startTime, slots: [slot] });
  }
  return groups;
}

async function showCourts(turn: BookingTurn, desk: BookingDesk, settings: ClubBookingSettings, date: string, startTime: string) {
  const result = await desk.availability({
    clubId: settings.clubId,
    date,
    now: turn.input.now,
    offset: 0,
    limit: DAY_SLOT_LIMIT,
  });
  const slots = result.slots.filter((slot) => slot.startTime === startTime);
  if (slots.length === 0) {
    turn.say(COPY.slotGone);
    await showDay(turn, desk, settings, date);
    return;
  }
  if (slots.length === 1) {
    await beginConfirm(turn, desk, slots[0].id);
    return;
  }
  offer(
    turn,
    "AWAITING_TIME_SLOT",
    COPY.pickCourt(startTime),
    [
      ...slots.map((slot) => ({
        id: `slot:${slot.id}`,
        label: slot.courtName,
        description: settings.showPrices && slot.pricePerPlayer != null ? `${money(slot.pricePerPlayer)} por jugador` : undefined,
        slotId: slot.id,
        date,
      })),
      { id: "other-slot", label: COPY.otherSlot },
    ],
    { intent: turn.context.flow.intent ?? "availability", date },
    "pick_court"
  );
}

async function pickDate(turn: BookingTurn, desk: BookingDesk, date: string) {
  const settings = await requireSettings(turn, desk);
  if (!settings) return;
  const today = clubDay(settings, turn.input.now);
  if (date < today) {
    turn.say(COPY.pastDate);
    turn.outcome = "past_date";
    return;
  }
  await showDay(turn, desk, settings, date);
}

function slotLines(settings: ClubBookingSettings, slot: AvailabilitySlot): string[] {
  const lines = [
    `📍 ${settings.publicName}`,
    `🏟️ ${slot.courtName}`,
    `📅 ${formatLongDate(slot.date)}`,
    `🕗 ${slot.startTime} a ${slot.endTime}`,
  ];
  if (settings.showPrices && slot.pricePerPlayer != null) {
    lines.push(`💰 ${money(slot.pricePerPlayer)} por jugador`);
    if (slot.priceTotal != null) lines.push(`Cancha completa: ${money(slot.priceTotal)}`);
  }
  return lines;
}

async function beginConfirm(turn: BookingTurn, desk: BookingDesk, slotId: number) {
  const settings = await requireSettings(turn, desk);
  if (!settings) return;
  if (!settings.bookingsEnabled || turn.context.flow.intent !== "book") {
    await sayContact(
      turn,
      settings,
      `Hola, quisiera reservar en ${settings.publicName}.`
    );
    turn.outcome = "availability_only";
    return;
  }
  const slot = await desk.slot(settings.clubId, slotId);
  if (!slot || slot.clubId !== settings.clubId) {
    turn.say(COPY.slotGone);
    if (turn.context.flow.date) await showDay(turn, desk, settings, turn.context.flow.date);
    return;
  }

  const matches = (await turn.players()).filter((player) => player.clubId === settings.clubId);
  const resolution = resolvePlayerInClub(matches, settings.clubId);
  if (resolution.ambiguous || (turn.input.contact.phoneKey && (await desk.phoneMatchCount(settings.clubId, turn.input.contact.phoneKey)) > 1)) {
    await sayContact(turn, settings, `Hola, no pude identificarme para reservar en ${settings.publicName}.`);
    turn.say(COPY.ambiguousPlayer);
    turn.outcome = "player_ambiguous";
    return;
  }

  const flow = {
    ...turn.context.flow,
    slotId: slot.id,
    date: slot.date,
    expectedStart: slot.startTime,
    expectedEnd: slot.endTime,
    expectedPrice: slot.pricePerPlayer,
    confirmationKey: turn.newNonce() + turn.newNonce(),
  };

  if (resolution.playerId == null) {
    if (turn.input.contact.phoneKey && (await desk.phoneMatchCount(settings.clubId, turn.input.contact.phoneKey)) > 0) {
      turn.say(COPY.playerBlocked);
      turn.outcome = "player_blocked";
      return;
    }
    if (!settings.allowNewPlayers) {
      await sayContact(turn, settings, `Hola, quisiera registrarme para reservar en ${settings.publicName}.`);
      turn.say(COPY.newPlayersOff);
      turn.outcome = "new_players_off";
      return;
    }
    turn.setState("AWAITING_PLAYER_NAME", { flow });
    turn.say(COPY.askPlayerName);
    turn.outcome = "ask_player_name";
    return;
  }

  const status = await desk.playerStatus(settings.clubId, resolution.playerId);
  if (status !== "active") {
    turn.say(COPY.playerBlocked);
    turn.outcome = "player_blocked";
    return;
  }
  await askBookingConfirm(turn, settings, slot, flow);
}

async function askBookingConfirm(
  turn: BookingTurn,
  settings: ClubBookingSettings,
  slot: AvailabilitySlot,
  flow: ConversationContext["flow"]
) {
  const starts = slotStartsAt(slot.date, slot.startTime, settings.timeZone);
  const cancelMs = settings.minCancelNoticeMinutes * 60_000;
  let note = settings.cancellationsEnabled ? COPY.cancelPolicy(hoursLabel(settings.minCancelNoticeMinutes)) : COPY.cancelAtClub;
  if (settings.cancellationsEnabled && starts.getTime() - turn.input.now.getTime() < cancelMs) {
    note = COPY.cancelWarning(hoursLabel(settings.minCancelNoticeMinutes));
  }
  offer(
    turn,
    "AWAITING_BOOKING_CONFIRMATION",
    COPY.confirmBooking(slotLines(settings, slot), note),
    [
      { id: "confirm-booking", label: COPY.confirmBookingBtn },
      { id: "other-slot", label: COPY.otherSlot },
      { id: "abandon", label: COPY.cancelFlow },
    ],
    flow,
    "ask_booking_confirm"
  );
}

async function finishBooking(turn: BookingTurn, desk: BookingDesk) {
  const settings = await requireSettings(turn, desk);
  const flow = turn.context.flow;
  if (!settings || flow.slotId == null || !flow.confirmationKey || !flow.expectedStart || !flow.expectedEnd) {
    turn.say(COPY.expiredBooking);
    turn.outcome = "booking_expired";
    return;
  }
  const slot = await desk.slot(settings.clubId, flow.slotId);
  if (!slot) {
    turn.say(COPY.slotTaken);
    if (flow.date) await showDay(turn, desk, settings, flow.date);
    return;
  }
  if (
    slot.startTime !== flow.expectedStart ||
    slot.endTime !== flow.expectedEnd ||
    (flow.expectedPrice != null && slot.pricePerPlayer !== flow.expectedPrice)
  ) {
    turn.say(COPY.changedOffer);
    await askBookingConfirm(turn, settings, slot, {
      ...flow,
      expectedStart: slot.startTime,
      expectedEnd: slot.endTime,
      expectedPrice: slot.pricePerPlayer,
      confirmationKey: turn.newNonce() + turn.newNonce(),
    });
    return;
  }

  const matches = (await turn.players()).filter((player) => player.clubId === settings.clubId);
  const resolution = resolvePlayerInClub(matches, settings.clubId);
  const phone = waIdToE164(turn.input.contact.waId) ?? turn.input.contact.waId;
  const result = await desk.confirm({
    confirmationKey: flow.confirmationKey,
    contactId: turn.input.contact.id,
    clubId: settings.clubId,
    slotId: flow.slotId,
    playerId: resolution.playerId,
    firstName: flow.pendingFirstName ?? null,
    lastName: flow.pendingLastName ?? null,
    phone,
    expectedStart: flow.expectedStart,
    expectedEnd: flow.expectedEnd,
    expectedPrice: settings.showPrices ? flow.expectedPrice ?? null : null,
  });

  if (!result.ok) {
    if (result.code === "taken") {
      turn.say(COPY.slotTaken);
      if (flow.date) await showDay(turn, desk, settings, flow.date);
      return;
    }
    if (result.code === "changed") {
      turn.say(COPY.changedOffer);
      if (flow.date) await showDay(turn, desk, settings, flow.date);
      return;
    }
    if (result.code === "limit" && settings.maxFutureBookings != null) {
      turn.say(COPY.bookingLimit(settings.maxFutureBookings));
      turn.outcome = "booking_limit";
      return;
    }
    if (result.code === "new_players_off") {
      turn.say(COPY.newPlayersOff);
      turn.outcome = "new_players_off";
      return;
    }
    turn.say(COPY.playerBlocked);
    turn.outcome = "booking_failed";
    return;
  }

  turn.context = { ...turn.context, activePlayerId: result.playerId };
  offer(
    turn,
    "MAIN_MENU",
    COPY.booked([
      `📍 ${settings.publicName}`,
      `🎾 ${slot.courtName}`,
      `📅 ${formatLongDate(slot.date)}`,
      `🕗 ${slot.startTime} a ${slot.endTime}`,
    ]),
    [
      { id: "mine", label: COPY.myBookings },
      { id: "menu", label: COPY.backMenu },
    ],
    {},
    "booked"
  );
}

function canAutoCancel(booking: PlayerBooking, settings: ClubBookingSettings, now: Date): boolean {
  if (!settings.cancellationsEnabled) return false;
  if (booking.source !== "manual" || booking.channel !== "whatsapp") return false;
  if (booking.responsiblePlayerId == null) return false;
  const starts = slotStartsAt(booking.date, booking.startTime, settings.timeZone);
  return starts.getTime() - now.getTime() >= settings.minCancelNoticeMinutes * 60_000 && starts.getTime() > now.getTime();
}

async function showBookings(turn: BookingTurn, desk: BookingDesk) {
  const settings = await requireSettings(turn, desk);
  if (!settings?.myBookingsEnabled) {
    turn.say(COPY.bookingsOff);
    return;
  }
  const playerId = turn.context.activePlayerId;
  if (playerId == null) {
    offer(
      turn,
      "MAIN_MENU",
      COPY.noBookings(settings.publicName),
      [
        { id: settings.bookingsEnabled ? "book" : "availability", label: settings.bookingsEnabled ? COPY.bookAction : COPY.seeAvailability },
        { id: "menu", label: COPY.backMenu },
      ],
      {},
      "no_bookings"
    );
    return;
  }
  const status = await desk.playerStatus(settings.clubId, playerId);
  if (status !== "active") {
    turn.say(COPY.ambiguousPlayer);
    return;
  }
  const bookings = (await desk.listBookings(settings.clubId, playerId, turn.input.now)).filter((booking) => {
    const starts = slotStartsAt(booking.date, booking.startTime, settings.timeZone);
    return starts.getTime() > turn.input.now.getTime() && booking.responsiblePlayerId === playerId;
  });
  if (!bookings.length) {
    offer(
      turn,
      "MAIN_MENU",
      COPY.noBookings(settings.publicName),
      [
        { id: settings.bookingsEnabled ? "book" : "availability", label: settings.bookingsEnabled ? COPY.bookAction : COPY.seeAvailability },
        { id: "menu", label: COPY.backMenu },
      ],
      {},
      "no_bookings"
    );
    return;
  }
  offer(
    turn,
    "VIEWING_BOOKINGS",
    `${COPY.bookingsIntro(settings.publicName)}\n\n${COPY.pickBooking}`,
    bookings.slice(0, 9).map((booking) => ({
      id: `booking:${booking.slotId}`,
      label: `${formatShortDate(booking.date)} ${booking.startTime}`,
      description: `${booking.startTime} a ${booking.endTime} · ${booking.courtName}`,
      slotId: booking.slotId,
    })),
    {},
    "my_bookings"
  );
}

async function showBookingDetail(turn: BookingTurn, desk: BookingDesk, slotId: number) {
  const settings = await requireSettings(turn, desk);
  const playerId = turn.context.activePlayerId;
  if (!settings || playerId == null) return;
  const booking = (await desk.listBookings(settings.clubId, playerId, turn.input.now)).find(
    (item) => item.slotId === slotId && item.clubId === settings.clubId && item.responsiblePlayerId === playerId
  );
  if (!booking) {
    turn.say(COPY.slotGone);
    await showBookings(turn, desk);
    return;
  }
  const lines = [
    `📍 ${settings.publicName}`,
    `🎾 ${booking.courtName}`,
    `📅 ${formatLongDate(booking.date)}`,
    `🕗 ${booking.startTime} a ${booking.endTime}`,
  ];
  const options: FlowOption[] = [];
  if (canAutoCancel(booking, settings, turn.input.now)) options.push({ id: "cancel-booking", label: COPY.cancelYes });
  options.push({ id: "mine", label: COPY.myBookings });
  options.push({ id: "menu", label: COPY.backMenu });
  if (!canAutoCancel(booking, settings, turn.input.now)) {
    const starts = slotStartsAt(booking.date, booking.startTime, settings.timeZone);
    const late = starts.getTime() - turn.input.now.getTime() < settings.minCancelNoticeMinutes * 60_000;
    turn.say(lines.join("\n"));
    if (!settings.cancellationsEnabled) turn.say(COPY.cancellationsOff);
    else if (booking.channel !== "whatsapp" || booking.source !== "manual") turn.say(COPY.cancelAtDesk);
    else if (late) {
      turn.say(COPY.cancelLate(hoursLabel(settings.minCancelNoticeMinutes)));
      await sayContact(
        turn,
        settings,
        `Hola, quisiera consultar por la cancelación de mi reserva del ${formatLongDate(booking.date)} a las ${booking.startTime} en ${booking.courtName}.`
      );
    }
  }
  offer(turn, "VIEWING_BOOKING_DETAIL", lines.join("\n"), options.slice(0, 3), { slotId }, "booking_detail");
}

export async function handleBookingOption(turn: BookingTurn, desk: BookingDesk, option: FlowOption, clubName: string): Promise<boolean> {
  if (option.id === "book") {
    await startDateAsk(turn, desk, "book");
    return true;
  }
  if (option.id === "availability") {
    await startDateAsk(turn, desk, "availability");
    return true;
  }
  if (option.id === "mine") {
    await showBookings(turn, desk);
    return true;
  }
  if (option.id === "more") {
    await showMore(turn);
    return true;
  }
  if (option.id === "menu") {
    await showMainMenu(turn, desk, clubName, null);
    return true;
  }
  if (option.id === "contact") {
    const settings = await requireSettings(turn, desk);
    if (settings) await sayContact(turn, settings, `Hola, quisiera hacer una consulta sobre ${settings.publicName}.`);
    turn.outcome = "contact";
    return true;
  }
  if (option.id === "today" || option.id === "tomorrow") {
    const settings = await requireSettings(turn, desk);
    if (!settings) return true;
    const today = clubDay(settings, turn.input.now);
    await pickDate(turn, desk, option.id === "today" ? today : addDaysIso(today, 1));
    return true;
  }
  if (option.id === "other") {
    const settings = await requireSettings(turn, desk);
    if (settings) await showGeneratedDates(turn, desk, settings);
    return true;
  }
  if (option.id.startsWith("date:") && option.date) {
    await pickDate(turn, desk, option.date);
    return true;
  }
  if (option.id.startsWith("time:") && option.date) {
    const settings = await requireSettings(turn, desk);
    if (settings) await showCourts(turn, desk, settings, option.date, option.id.slice("time:".length));
    return true;
  }
  if (option.slotId != null && option.id.startsWith("slot:")) {
    await beginConfirm(turn, desk, option.slotId);
    return true;
  }
  if (option.id === "other-slot" && turn.context.flow.date) {
    const settings = await requireSettings(turn, desk);
    if (settings) await showDay(turn, desk, settings, turn.context.flow.date);
    return true;
  }
  if (option.id === "abandon") {
    turn.say(COPY.flowAbandoned);
    await showMainMenu(turn, desk, clubName, null);
    return true;
  }
  if (option.id === "confirm-booking") {
    await finishBooking(turn, desk);
    return true;
  }
  if (option.id === "confirm-player") {
    const settings = await requireSettings(turn, desk);
    const slotId = turn.context.flow.slotId;
    if (!settings || slotId == null) return true;
    const slot = await desk.slot(settings.clubId, slotId);
    if (!slot) {
      turn.say(COPY.slotGone);
      return true;
    }
    await askBookingConfirm(turn, settings, slot, turn.context.flow);
    return true;
  }
  if (option.id === "correct-player") {
    turn.setState("AWAITING_PLAYER_NAME", { flow: { ...turn.context.flow, pendingFirstName: undefined, pendingLastName: undefined } });
    turn.say(COPY.askPlayerName);
    return true;
  }
  if (option.slotId != null && option.id.startsWith("booking:")) {
    await showBookingDetail(turn, desk, option.slotId);
    return true;
  }
  if (option.id === "cancel-booking" && turn.context.flow.slotId != null) {
    offer(
      turn,
      "AWAITING_CANCELLATION_CONFIRMATION",
      COPY.askCancel,
      [
        { id: "cancel-yes", label: COPY.cancelYes },
        { id: "keep", label: COPY.keepBooking },
      ],
      { slotId: turn.context.flow.slotId, confirmationKey: turn.newNonce() + turn.newNonce() },
      "ask_cancel"
    );
    return true;
  }
  if (option.id === "keep") {
    await showBookings(turn, desk);
    return true;
  }
  if (option.id === "cancel-yes") {
    const settings = await requireSettings(turn, desk);
    const playerId = turn.context.activePlayerId;
    const slotId = turn.context.flow.slotId;
    const key = turn.context.flow.confirmationKey;
    if (!settings || playerId == null || slotId == null || !key) {
      turn.say(COPY.expiredBooking);
      return true;
    }
    const result = await desk.cancel({
      confirmationKey: key,
      contactId: turn.input.contact.id,
      clubId: settings.clubId,
      slotId,
      playerId,
    });
    if (!result.ok) {
      if (result.code === "late") turn.say(COPY.cancelLate(hoursLabel(settings.minCancelNoticeMinutes)));
      else turn.say(COPY.cancelAtDesk);
      turn.outcome = "cancel_rejected";
      return true;
    }
    offer(
      turn,
      "MAIN_MENU",
      COPY.cancelled,
      [
        { id: "book", label: COPY.bookAnother },
        { id: "menu", label: COPY.backMenu },
      ],
      {},
      "cancelled"
    );
    return true;
  }
  if (option.id.startsWith("clarify:")) {
    const date = option.date;
    if (date) await pickDate(turn, desk, date);
    return true;
  }
  return false;
}

export async function handleBookingText(turn: BookingTurn, desk: BookingDesk, text: string, clubName: string): Promise<boolean> {
  const state = turn.context.state;
  const bookingStates: ConversationState[] = [
    "MAIN_MENU",
    "AWAITING_BOOKING_DATE",
    "AWAITING_CUSTOM_DATE",
    "AWAITING_DATE_CLARIFICATION",
    "VIEWING_AVAILABILITY",
    "AWAITING_TIME_SLOT",
    "AWAITING_PLAYER_NAME",
    "AWAITING_PLAYER_CONFIRMATION",
    "AWAITING_BOOKING_CONFIRMATION",
    "VIEWING_BOOKINGS",
    "VIEWING_BOOKING_DETAIL",
    "AWAITING_CANCELLATION_CONFIRMATION",
  ];
  if (!bookingStates.includes(state) && state !== "CLUB_SELECTED") return false;

  if (state === "AWAITING_PLAYER_NAME") {
    const parts = text.trim().split(/\s+/).filter(Boolean);
    if (parts.length < 2) {
      turn.say(COPY.needFullName);
      turn.outcome = "need_full_name";
      return true;
    }
    const first = parts[0];
    const last = parts.slice(1).join(" ");
    const phone = waIdToE164(turn.input.contact.waId) ?? turn.input.contact.waId;
    offer(
      turn,
      "AWAITING_PLAYER_CONFIRMATION",
      COPY.confirmPlayer(`${first} ${last}`, phone),
      [
        { id: "confirm-player", label: COPY.confirmYes },
        { id: "correct-player", label: COPY.correctData },
        { id: "abandon", label: COPY.cancelFlow },
      ],
      { ...turn.context.flow, pendingFirstName: first, pendingLastName: last },
      "confirm_player"
    );
    return true;
  }

  if (state === "AWAITING_BOOKING_DATE" || state === "AWAITING_CUSTOM_DATE" || state === "CLUB_SELECTED" || state === "MAIN_MENU") {
    const settings = turn.context.activeClubId != null ? await desk.settings(turn.context.activeClubId) : null;
    if (settings && (state === "AWAITING_BOOKING_DATE" || state === "AWAITING_CUSTOM_DATE")) {
      const parsed = parseSpokenDate(text, turn.input.now, settings.timeZone, clubDay(settings, turn.input.now));
      if (parsed.kind === "date") {
        await pickDate(turn, desk, parsed.date);
        return true;
      }
      if (parsed.kind === "past") {
        turn.say(COPY.pastDate);
        return true;
      }
      if (parsed.kind === "invalid") {
        turn.say(COPY.invalidDate);
        return true;
      }
      if (parsed.kind === "ambiguous") {
        offer(
          turn,
          "AWAITING_DATE_CLARIFICATION",
          COPY.ambiguousDate(parsed.dates.map(formatLongDate)),
          parsed.dates.map((date) => ({ id: `clarify:${date}`, label: formatShortDate(date), date })),
          { ...turn.context.flow, clarifyDates: parsed.dates },
          "ambiguous_date"
        );
        return true;
      }
    }
  }

  if (state === "CLUB_SELECTED" || state === "MAIN_MENU") {
    const normalized = normalizeSearchText(text);
    if (!normalized || normalized === "hola" || normalized === "menu") {
      await showMainMenu(turn, desk, clubName, null);
      return true;
    }
  }

  return false;
}

export async function handleBookingCommand(
  turn: BookingTurn,
  desk: BookingDesk,
  command: string,
  clubName: string
): Promise<boolean> {
  if (command === "menu" || command === "help") {
    await showMainMenu(turn, desk, clubName, null);
    return true;
  }
  if (command === "back" || command === "abandon") {
    turn.say(COPY.flowAbandoned);
    await showMainMenu(turn, desk, clubName, null);
    return true;
  }
  if (command === "book") {
    await startDateAsk(turn, desk, "book");
    return true;
  }
  if (command === "availability") {
    await startDateAsk(turn, desk, "availability");
    return true;
  }
  if (command === "my_bookings") {
    await showBookings(turn, desk);
    return true;
  }
  if (command === "contact") {
    const settings = await requireSettings(turn, desk);
    if (settings) await sayContact(turn, settings, `Hola, quisiera hacer una consulta sobre ${settings.publicName}.`);
    return true;
  }
  return false;
}
