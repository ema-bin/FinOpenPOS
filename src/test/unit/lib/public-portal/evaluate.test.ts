import { describe, expect, it } from "vitest";
import { evaluatePublicAvailability, type PublicCalendarSlot } from "@/lib/public-portal/evaluate";

const courts = [
  { id: 1, name: "Cancha 1" },
  { id: 2, name: "Cancha 2" },
];

function slot(
  patch: Partial<PublicCalendarSlot> & Pick<PublicCalendarSlot, "court_id" | "start_time" | "end_time">
): PublicCalendarSlot {
  return {
    courtName: patch.court_id === 2 ? "Cancha 2" : "Cancha 1",
    was_played: false,
    reservation_status: "free",
    reservation_source: null,
    class_block: null,
    tournament_block: null,
    ...patch,
  };
}

const base = {
  date: "2026-12-20",
  now: new Date("2026-12-20T12:00:00.000Z"),
  timeZone: "America/Argentina/Buenos_Aires",
  openTime: "10:00",
  closeTime: "01:00",
  overnight: true,
  occupancyStart: "13:00",
  occupancyEnd: "23:30",
  closedDates: [] as string[],
  courts,
  showPrices: false,
  prices: [],
};

describe("evaluatePublicAvailability", () => {
  it("marca disponibles solo los horarios libres del calendario generado", () => {
    const result = evaluatePublicAvailability({
      ...base,
      calendar: [
        slot({ id: 11, court_id: 1, start_time: "14:00", end_time: "15:30" }),
        slot({ court_id: 2, start_time: "14:00", end_time: "15:30", reservation_status: "reserved" }),
      ],
    });
    expect(result.status).toBe("AVAILABLE");
    expect(result.slots.find((item) => item.courtId === 1)?.state).toBe("available");
    expect(result.slots.find((item) => item.courtId === 1)?.slotId).toBe(11);
    expect(result.slots.find((item) => item.courtId === 2)?.state).toBe("occupied");
    expect(result.slots.every((item) => item.pricePerPlayer === undefined)).toBe(true);
  });

  it("incluye precio por jugador solo si está habilitado", () => {
    const result = evaluatePublicAvailability({
      ...base,
      showPrices: true,
      prices: [
        {
          courtId: 1,
          startTime: "13:00",
          endTime: "23:30",
          pricePerPlayer: 9000,
          validFrom: "2026-01-01",
          validUntil: null,
        },
      ],
      calendar: [slot({ court_id: 1, start_time: "20:00", end_time: "21:30" })],
    });
    expect(result.slots[0].pricePerPlayer).toBe(9000);
  });

  it("distingue cerrado, sin agenda, completo y horarios transcurridos", () => {
    expect(evaluatePublicAvailability({ ...base, closedDates: ["2026-12-20"], calendar: [] }).status).toBe("CLOSED");
    expect(evaluatePublicAvailability({ ...base, date: "2026-12-27", calendar: [] }).status).toBe(
      "SCHEDULE_NOT_GENERATED"
    );
    expect(
      evaluatePublicAvailability({
        ...base,
        calendar: [slot({ court_id: 1, start_time: "14:00", end_time: "15:30", reservation_status: "reserved" })],
      }).status
    ).toBe("FULLY_BOOKED");
    expect(
      evaluatePublicAvailability({
        ...base,
        now: new Date("2026-12-20T23:30:00.000Z"),
        calendar: [slot({ court_id: 1, start_time: "14:00", end_time: "15:30" })],
      }).status
    ).toBe("NO_ELIGIBLE_SLOTS");
  });

  it("oculta clases, torneos y turnos fijos", () => {
    const result = evaluatePublicAvailability({
      ...base,
      calendar: [
        slot({ court_id: 1, start_time: "15:30", end_time: "17:00", reservation_source: "fixed" }),
        slot({ court_id: 1, start_time: "17:00", end_time: "18:30", class_block: { label: "Clase" } }),
        slot({ court_id: 1, start_time: "18:30", end_time: "20:00", tournament_block: { label: "Torneo" } }),
        slot({ court_id: 2, start_time: "20:00", end_time: "21:30" }),
      ],
    });
    expect(result.slots.filter((item) => item.state === "available")).toHaveLength(1);
    expect(result.slots.find((item) => item.courtId === 2)?.state).toBe("available");
  });
});
