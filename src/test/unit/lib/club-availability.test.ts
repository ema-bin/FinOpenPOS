import { describe, expect, it } from "vitest";
import {
  evaluateClubAvailability,
  type ClubAvailabilityCalendarSlot,
  type ClubAvailabilityClub,
} from "@/lib/club-availability";

const club: ClubAvailabilityClub = {
  clubId: 7,
  clubName: "Padel Center Puan",
  timeZone: "America/Argentina/Buenos_Aires",
  openTime: "10:00",
  closeTime: "01:00",
  overnight: true,
  occupancyStart: "13:00",
  occupancyEnd: "23:30",
  contact: null,
  courts: [
    { id: 1, name: "Cancha 1" },
    { id: 2, name: "Cancha 2" },
  ],
  closedDates: [],
};

function slot(patch: Partial<ClubAvailabilityCalendarSlot> & Pick<ClubAvailabilityCalendarSlot, "court_id" | "start_time" | "end_time">): ClubAvailabilityCalendarSlot {
  return {
    courtName: patch.court_id === 2 ? "Cancha 2" : "Cancha 1",
    date: "2026-12-20",
    was_played: false,
    reservation_status: "free",
    reservation_source: null,
    class_block: null,
    tournament_block: null,
    ...patch,
  };
}

const sundayMorning = new Date("2026-12-20T12:00:00.000Z");

describe("evaluateClubAvailability", () => {
  it("devuelve horarios libres ordenados por hora y cancha", () => {
    const result = evaluateClubAvailability({
      date: "2026-12-20",
      now: sundayMorning,
      snapshot: {
        club,
        calendar: [
          slot({ court_id: 2, start_time: "15:30", end_time: "17:00" }),
          slot({ court_id: 1, start_time: "14:00", end_time: "15:30" }),
          slot({ court_id: 2, start_time: "14:00", end_time: "15:30" }),
        ],
      },
    });
    expect(result.status).toBe("AVAILABLE");
    expect(result.slots.map((item) => `${item.startTime} ${item.courtName}`)).toEqual([
      "14:00 Cancha 1",
      "14:00 Cancha 2",
      "15:30 Cancha 2",
    ]);
  });

  it("oculta reservados, fijos, clases, torneos y bloqueos de ocupación", () => {
    const result = evaluateClubAvailability({
      date: "2026-12-20",
      now: sundayMorning,
      snapshot: {
        club,
        calendar: [
          slot({ court_id: 1, start_time: "14:00", end_time: "15:30", reservation_status: "reserved" }),
          slot({ court_id: 1, start_time: "15:30", end_time: "17:00", reservation_source: "fixed" }),
          slot({ court_id: 1, start_time: "17:00", end_time: "18:30", class_block: { label: "Clase" } }),
          slot({ court_id: 1, start_time: "18:30", end_time: "20:00", tournament_block: { label: "Torneo" } }),
          slot({ court_id: 1, start_time: "11:00", end_time: "12:30" }),
          slot({ court_id: 2, start_time: "20:00", end_time: "21:30" }),
        ],
      },
    });
    expect(result.slots).toEqual([
      { courtName: "Cancha 2", startTime: "20:00", endTime: "21:30", durationMinutes: 90 },
    ]);
  });

  it("distingue calendario no generado, agenda completa y fecha pasada", () => {
    expect(evaluateClubAvailability({ date: "2026-12-27", now: sundayMorning, snapshot: { club, calendar: [] } }).status)
      .toBe("SCHEDULE_NOT_GENERATED");
    expect(evaluateClubAvailability({
      date: "2026-12-20",
      now: sundayMorning,
      snapshot: { club, calendar: [slot({ court_id: 1, start_time: "14:00", end_time: "15:30", reservation_status: "reserved" })] },
    }).status).toBe("FULLY_BOOKED");
    expect(evaluateClubAvailability({ date: "2026-12-18", now: sundayMorning, snapshot: { club, calendar: [] } }).status)
      .toBe("NO_ELIGIBLE_SLOTS");
  });

  it("en calendario parcial muestra solo la cancha generada", () => {
    const result = evaluateClubAvailability({
      date: "2026-12-20",
      now: sundayMorning,
      snapshot: { club, calendar: [slot({ court_id: 1, start_time: "16:00", end_time: "17:30" })] },
    });
    expect(result.slots).toHaveLength(1);
    expect(result.slots[0].courtName).toBe("Cancha 1");
  });

  it("respeta duraciones distintas, cambio de mes, de año y zona argentina", () => {
    const result = evaluateClubAvailability({
      date: "2027-01-01",
      now: new Date("2026-12-31T15:00:00.000Z"),
      snapshot: {
        club,
        calendar: [slot({ court_id: 1, start_time: "18:00", end_time: "19:00", date: "2027-01-01" })],
      },
    });
    expect(result.status).toBe("AVAILABLE");
    expect(result.slots[0].durationMinutes).toBe(60);
    expect(result.date).toBe("2027-01-01");
  });

  it("marca cerrado solo si la fecha está identificada como tal", () => {
    const result = evaluateClubAvailability({
      date: "2026-12-25",
      now: sundayMorning,
      snapshot: { club: { ...club, closedDates: ["2026-12-25"] }, calendar: [] },
    });
    expect(result.status).toBe("CLOSED");
  });

  it("oculta horarios de hoy que ya pasaron", () => {
    const result = evaluateClubAvailability({
      date: "2026-12-20",
      now: new Date("2026-12-20T20:00:00.000Z"),
      snapshot: {
        club,
        calendar: [
          slot({ court_id: 1, start_time: "14:00", end_time: "15:30" }),
          slot({ court_id: 1, start_time: "18:30", end_time: "20:00" }),
        ],
      },
    });
    expect(result.slots.map((item) => item.startTime)).toEqual(["18:30"]);
  });
});
