import { describe, expect, it } from "vitest";
import { queryAvailability, slotStartsAt, type CalendarSlot } from "@/lib/court-availability";
import { parseSpokenDate } from "@/lib/whatsapp-cloud/conversation/dates";

const TZ = "America/Argentina/Buenos_Aires";

function slot(patch: Partial<CalendarSlot> & Pick<CalendarSlot, "id" | "startTime" | "endTime">): CalendarSlot {
  return {
    courtId: 1,
    courtName: "Cancha 1",
    courtActive: true,
    date: "2026-12-20",
    reservationStatus: "free",
    wasPlayed: false,
    hasOperationalRecord: false,
    ...patch,
  };
}

const base = {
  clubId: 1,
  date: "2026-12-20",
  now: new Date("2026-12-20T12:00:00.000Z"),
  timeZone: TZ,
  minNoticeMinutes: 30,
  enabledCourtIds: null,
  closed: false,
  blocks: [],
  fixedHolds: [],
  prices: [
    {
      courtId: 1,
      startTime: "10:00",
      endTime: "23:00",
      pricePerPlayer: 9000,
      validFrom: "1970-01-01",
      validUntil: null,
    },
  ],
};

describe("disponibilidad", () => {
  it("sin horarios generados no inventa agenda", () => {
    const result = queryAvailability({ ...base, slots: [] });
    expect(result.status).toBe("SCHEDULE_NOT_GENERATED");
    expect(result.slots).toEqual([]);
  });

  it("día cerrado no se confunde con agenda pendiente", () => {
    expect(queryAvailability({ ...base, closed: true, slots: [] }).status).toBe("CLOSED");
  });

  it("ofrece solo horarios libres del calendario generado", () => {
    const result = queryAvailability({
      ...base,
      slots: [
        slot({ id: 1, startTime: "18:00", endTime: "19:30" }),
        slot({ id: 2, startTime: "20:00", endTime: "21:30", reservationStatus: "reserved" }),
      ],
    });
    expect(result.status).toBe("AVAILABLE");
    expect(result.slots.map((item) => item.id)).toEqual([1]);
    expect(result.slots[0].pricePerPlayer).toBe(9000);
    expect(result.slots[0].priceTotal).toBe(36000);
  });

  it("un turno con jugadores cargados no se ofrece aunque la reserva esté libre", () => {
    const result = queryAvailability({
      ...base,
      slots: [slot({ id: 3, startTime: "18:00", endTime: "19:30", hasOperationalRecord: true })],
    });
    expect(result.status).toBe("FULLY_BOOKED");
  });

  it("una clase que se superpone ocupa el horario", () => {
    const result = queryAvailability({
      ...base,
      slots: [slot({ id: 4, startTime: "18:00", endTime: "19:30" })],
      blocks: [{ courtId: 1, startTime: "18:30", endTime: "19:30" }],
    });
    expect(result.status).toBe("FULLY_BOOKED");
  });

  it("un turno fijo vigente ocupa aunque el horario siga libre", () => {
    const result = queryAvailability({
      ...base,
      slots: [slot({ id: 5, startTime: "18:00", endTime: "19:30" })],
      fixedHolds: [
        {
          courtId: 1,
          weekday: 0,
          startTime: "18:00",
          endTime: "19:30",
          validFrom: "2026-01-01",
          validUntil: null,
          suspendedFrom: null,
          suspendedUntil: null,
          exceptionDates: [],
        },
      ],
    });
    expect(result.status).toBe("FULLY_BOOKED");
  });

  it("respeta anticipación mínima y canchas no habilitadas", () => {
    const soon = queryAvailability({
      ...base,
      now: new Date("2026-12-20T20:40:00.000Z"),
      slots: [slot({ id: 6, startTime: "18:00", endTime: "19:30" })],
    });
    expect(soon.status).toBe("NO_ELIGIBLE_SLOTS");

    const hidden = queryAvailability({
      ...base,
      enabledCourtIds: [9],
      slots: [slot({ id: 7, startTime: "18:00", endTime: "19:30" })],
    });
    expect(hidden.status).toBe("NO_ELIGIBLE_SLOTS");
  });

  it("calendario parcial ofrece solo lo generado", () => {
    const result = queryAvailability({
      ...base,
      slots: [slot({ id: 8, courtId: 1, startTime: "18:00", endTime: "19:30" })],
    });
    expect(result.slots).toHaveLength(1);
    expect(result.slots[0].courtId).toBe(1);
  });

  it("el inicio usa la zona del complejo", () => {
    const starts = slotStartsAt("2026-12-20", "20:00", TZ);
    expect(starts.toISOString()).toBe("2026-12-20T23:00:00.000Z");
  });
});

describe("fechas dichas", () => {
  const now = new Date("2026-12-19T15:00:00.000Z");

  it("resuelve hoy, mañana y una fecha corta", () => {
    expect(parseSpokenDate("hoy", now, TZ)).toEqual({ kind: "date", date: "2026-12-19" });
    expect(parseSpokenDate("mañana", now, TZ)).toEqual({ kind: "date", date: "2026-12-20" });
    expect(parseSpokenDate("21/12", now, TZ)).toEqual({ kind: "date", date: "2026-12-21" });
    expect(parseSpokenDate("21/12/2026", now, TZ)).toEqual({ kind: "date", date: "2026-12-21" });
  });

  it("rechaza fechas imposibles y pasadas", () => {
    expect(parseSpokenDate("31/02", now, TZ).kind).toBe("invalid");
    expect(parseSpokenDate("01/01/2020", now, TZ).kind).toBe("past");
  });

  it("un día de la semana que es hoy pide aclaración", () => {
    const saturday = new Date("2026-12-19T15:00:00.000Z");
    expect(parseSpokenDate("sábado", saturday, TZ)).toEqual({
      kind: "ambiguous",
      dates: ["2026-12-19", "2026-12-26"],
    });
  });
});
