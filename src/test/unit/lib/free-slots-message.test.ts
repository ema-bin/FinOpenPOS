import { describe, expect, it } from "vitest";
import { courtAvailabilityCards, freeSlotsBlock, freeSlotsStart, publishedFreeSlots, type FreeSlotInput } from "@/lib/free-slots-message";

const courts = [
  { id: 1, name: "C1" },
  { id: 2, name: "C2" },
];

const wide = { start: "10:00", end: "02:00" };

function plus90(start: string): string {
  const [hour, minute] = start.split(":").map(Number);
  const total = (hour * 60 + minute + 90) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

function slot(courtId: number, start: string, patch: Partial<FreeSlotInput> = {}): FreeSlotInput {
  return {
    court_id: courtId,
    start_time: `${start}:00`,
    end_time: `${plus90(start)}:00`,
    was_played: false,
    reservation_status: "free",
    reservation_source: null,
    class_block: null,
    tournament_block: null,
    ...patch,
  };
}

describe("mensaje de turnos libres", () => {
  it("agrupa las canchas por horario y deja afuera lo ocupado", () => {
    const text = freeSlotsBlock({
      date: "2026-11-27",
      courts,
      openTime: "10:00",
      window: wide,
      slots: [
        slot(2, "13:00"),
        slot(1, "13:00"),
        slot(1, "14:30"),
        slot(2, "14:30", { reservation_status: "reserved", reservation_source: "manual" }),
        slot(1, "16:00", { class_block: { label: "Clase" } }),
        slot(2, "16:00"),
        slot(1, "17:30", { reservation_source: "fixed" }),
        slot(2, "17:30", { tournament_block: { label: "Torneo" } }),
        slot(1, "22:00"),
      ],
    });
    expect(text).toBe([
      "*TURNOS LIBRES VIERNES:*",
      "-13:00 hs C1 y C2",
      "-14:30 hs C1",
      "-16:00 hs C2",
      "-22:00 hs C1",
    ].join("\n"));
  });

  it("solo comparte turnos dentro del rango del índice de ocupación", () => {
    const text = freeSlotsBlock({
      date: "2026-11-27",
      courts,
      openTime: "10:00",
      window: { start: "13:00", end: "23:30" },
      slots: [slot(1, "10:00"), slot(1, "11:30"), slot(1, "13:00"), slot(2, "22:00"), slot(1, "23:30")],
    });
    expect(text).toBe("*TURNOS LIBRES VIERNES:*\n-13:00 hs C1\n-22:00 hs C2");
  });

  it("hoy arranca desde la hora actual y lo de madrugada va al final", () => {
    const text = freeSlotsBlock({
      date: "2026-11-27",
      courts,
      openTime: "13:00",
      window: { start: "13:00", end: "02:00" },
      fromOrder: 16 * 60 + 10,
      slots: [slot(1, "00:30"), slot(1, "16:00"), slot(1, "17:30"), slot(2, "23:00")],
    });
    expect(text).toBe("*TURNOS LIBRES VIERNES:*\n-17:30 hs C1\n-23:00 hs C2\n-00:30 hs C1");
  });

  it("arma los libres de cada cancha y deja afuera las que no tienen", () => {
    const cards = courtAvailabilityCards({
      courts: [...courts, { id: 3, name: "C3" }],
      openTime: "10:00",
      window: { start: "13:00", end: "23:30" },
      slots: [
        slot(1, "10:00"),
        slot(1, "13:00"),
        slot(1, "14:30", { reservation_status: "reserved", reservation_source: "manual" }),
        slot(1, "16:00", { class_block: { label: "Clase" } }),
        slot(2, "13:00", { was_played: true }),
        slot(2, "22:00"),
        slot(2, "23:30"),
        slot(3, "18:00", { tournament_block: { label: "Torneo" } }),
      ],
    });
    expect(cards).toEqual([
      { courtId: 1, courtName: "C1", times: ["13:00"] },
      { courtId: 2, courtName: "C2", times: ["22:00"] },
    ]);
  });

  it("en la imagen de hoy arranca desde la hora actual, como el WhatsApp", () => {
    const cards = courtAvailabilityCards({
      courts,
      openTime: "13:00",
      window: { start: "13:00", end: "02:00" },
      fromOrder: 16 * 60 + 10,
      slots: [slot(1, "00:30"), slot(1, "13:00"), slot(1, "16:00"), slot(1, "17:30"), slot(2, "23:00")],
    });
    expect(cards).toEqual([
      { courtId: 1, courtName: "C1", times: ["17:30", "00:30"] },
      { courtId: 2, courtName: "C2", times: ["23:00"] },
    ]);
  });

  it("sin libres lo dice", () => {
    expect(freeSlotsBlock({ date: "2026-11-28", courts, openTime: "13:00", window: wide, slots: [] }))
      .toBe("*TURNOS LIBRES SÁBADO:*\nSin turnos libres");
  });

  it("la lista publicada es la misma que arma el mensaje", () => {
    const input = {
      courts,
      openTime: "13:00",
      window: { start: "13:00", end: "02:00" },
      fromOrder: 16 * 60 + 10,
      slots: [slot(1, "00:30"), slot(1, "16:00"), slot(1, "17:30"), slot(2, "23:00"), slot(2, "17:30")],
    };
    expect(publishedFreeSlots(input).map((item) => `${item.start_time.slice(0, 5)} ${item.court_id}`)).toEqual([
      "17:30 1",
      "17:30 2",
      "23:00 2",
      "00:30 1",
    ]);
    expect(freeSlotsBlock({ date: "2026-11-27", ...input })).toBe(
      "*TURNOS LIBRES VIERNES:*\n-17:30 hs C1 y C2\n-23:00 hs C2\n-00:30 hs C1"
    );
  });

  it("después de medianoche sigue el día anterior si el club cierra de madrugada", () => {
    const club = { openTime: "13:00", closeTime: "01:00", overnight: true };
    expect(freeSlotsStart({ date: "2026-11-28", hour: 0, minute: 20, ...club }))
      .toEqual({ date: "2026-11-27", fromOrder: 1460 });
    expect(freeSlotsStart({ date: "2026-11-27", hour: 11, minute: 43, ...club }))
      .toEqual({ date: "2026-11-27", fromOrder: 703 });
  });
});
