import type { ClubAvailabilityStatus } from "@/lib/club-availability";
import { durationMinutes, priceForSlot, type PriceRule } from "@/lib/court-availability";
import {
  clubLocalClock,
  freeSlotsStart,
  publishedFreeSlots,
  slotIsFree,
  slotPublishedAsFree,
  type FreeSlotInput,
} from "@/lib/free-slots-message";
import type { PublicAvailabilitySlot, PublicSlotState } from "@/lib/public-portal/types";

export type PublicCalendarSlot = FreeSlotInput & {
  id?: number;
  courtName: string;
};

export function evaluatePublicAvailability(input: {
  date: string;
  now: Date;
  timeZone: string;
  openTime: string;
  closeTime: string;
  overnight: boolean;
  occupancyStart: string;
  occupancyEnd: string;
  closedDates: string[];
  courts: Array<{ id: number; name: string }>;
  calendar: PublicCalendarSlot[];
  courtId?: number | null;
  showPrices: boolean;
  prices: PriceRule[];
}): { status: ClubAvailabilityStatus; slots: PublicAvailabilitySlot[] } {
  if (input.closedDates.includes(input.date)) {
    return { status: "CLOSED", slots: [] };
  }

  const clockNow = clubLocalClock(input.now, input.timeZone);
  const start = freeSlotsStart({
    date: clockNow.date,
    hour: clockNow.hour,
    minute: clockNow.minute,
    openTime: input.openTime,
    closeTime: input.closeTime,
    overnight: input.overnight,
  });
  if (input.date < start.date) {
    return { status: "NO_ELIGIBLE_SLOTS", slots: [] };
  }
  if (input.calendar.length === 0) {
    return { status: "SCHEDULE_NOT_GENERATED", slots: [] };
  }

  const courts = input.courtId
    ? input.courts.filter((court) => court.id === input.courtId)
    : input.courts;
  const calendar = input.calendar.filter((slot) => courts.some((court) => court.id === slot.court_id));
  if (calendar.length === 0) {
    return { status: "SCHEDULE_NOT_GENERATED", slots: [] };
  }

  const fromOrder = input.date === start.date ? start.fromOrder : undefined;
  const window = { start: input.occupancyStart, end: input.occupancyEnd };
  const published = publishedFreeSlots({
    slots: calendar,
    courts,
    openTime: input.openTime,
    window,
    fromOrder,
  });
  const publishedKeys = new Set(published.map((slot) => `${slot.court_id}|${slot.start_time}`));

  const slots: PublicAvailabilitySlot[] = calendar
    .map((slot) => {
      const key = `${slot.court_id}|${slot.start_time}`;
      let state: PublicSlotState = "unavailable";
      if (publishedKeys.has(key)) state = "available";
      else if (!slotIsFree(slot)) state = "occupied";
      else if (
        slotPublishedAsFree(slot, {
          courts,
          openTime: input.openTime,
          window,
        })
      ) {
        state = "unavailable";
      }
      const price = input.showPrices
        ? priceForSlot(input.prices, slot.court_id, input.date, slot.start_time)
        : undefined;
      return {
        ...(slot.id != null ? { slotId: slot.id } : {}),
        courtId: slot.court_id,
        courtName: slot.courtName,
        startTime: slot.start_time.slice(0, 5),
        endTime: slot.end_time.slice(0, 5),
        durationMinutes: durationMinutes(slot.start_time, slot.end_time),
        state,
        ...(input.showPrices ? { pricePerPlayer: price } : {}),
      };
    })
    .sort((left, right) => left.startTime.localeCompare(right.startTime) || left.courtName.localeCompare(right.courtName));

  if (published.length > 0) return { status: "AVAILABLE", slots };

  const anyStillOpen = calendar.some((slot) =>
    slotPublishedAsFree(
      {
        ...slot,
        was_played: false,
        reservation_status: "free",
        reservation_source: null,
        class_block: null,
        tournament_block: null,
      },
      { courts, openTime: input.openTime, window, fromOrder }
    )
  );
  if (!anyStillOpen) return { status: "NO_ELIGIBLE_SLOTS", slots };
  return { status: "FULLY_BOOKED", slots };
}
