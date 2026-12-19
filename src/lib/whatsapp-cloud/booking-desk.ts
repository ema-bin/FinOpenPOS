import type { AvailabilityResult } from "@/lib/court-availability";

export type ClubBookingSettings = {
  clubId: number;
  enabled: boolean;
  availabilityEnabled: boolean;
  bookingsEnabled: boolean;
  myBookingsEnabled: boolean;
  cancellationsEnabled: boolean;
  showPrices: boolean;
  minBookingNoticeMinutes: number;
  minCancelNoticeMinutes: number;
  /** null = sin límite. */
  maxFutureBookings: number | null;
  allowNewPlayers: boolean;
  enabledCourtIds: number[] | null;
  adminWhatsappPhone: string | null;
  reservationContact: string | null;
  timeZone: string;
  publicName: string;
  openTime: string;
  closeTime: string;
  overnight: boolean;
  occupancyStart: string;
  occupancyEnd: string;
};

export type PlayerBooking = {
  slotId: number;
  clubId: number;
  courtName: string;
  date: string;
  startTime: string;
  endTime: string;
  source: "manual" | "fixed" | null;
  channel: "admin" | "whatsapp" | null;
  responsiblePlayerId: number | null;
};

export type ConfirmBookingInput = {
  confirmationKey: string;
  contactId: number;
  clubId: number;
  slotId: number;
  playerId: number | null;
  firstName: string | null;
  lastName: string | null;
  phone: string | null;
  expectedStart: string;
  expectedEnd: string;
  expectedPrice: number | null;
};

export type ConfirmBookingResult =
  | { ok: true; duplicate: boolean; slotId: number; playerId: number }
  | { ok: false; code: "taken" | "changed" | "limit" | "notice" | "player" | "new_players_off" | "unavailable" };

export type CancelBookingResult =
  | { ok: true; duplicate: boolean }
  | { ok: false; code: "late" | "not_allowed" | "has_record" | "started" | "missing" };

/** Puerto del bot. La implementación real lee el calendario y llama a las RPC. */
export interface BookingDesk {
  settings(clubId: number): Promise<ClubBookingSettings | null>;
  availability(input: {
    clubId: number;
    date: string;
    now: Date;
    courtId?: number | null;
    offset?: number;
    limit?: number;
  }): Promise<AvailabilityResult>;
  generatedDates(clubId: number, fromDate: string, limit: number): Promise<string[]>;
  slot(clubId: number, slotId: number): Promise<AvailabilityResult["slots"][number] | null>;
  listBookings(clubId: number, playerId: number, now: Date): Promise<PlayerBooking[]>;
  confirm(input: ConfirmBookingInput): Promise<ConfirmBookingResult>;
  cancel(input: {
    confirmationKey: string;
    contactId: number;
    clubId: number;
    slotId: number;
    playerId: number;
  }): Promise<CancelBookingResult>;
  playerStatus(clubId: number, playerId: number): Promise<"active" | "inactive" | "missing">;
  phoneMatchCount(clubId: number, phoneKey: string): Promise<number>;
}
