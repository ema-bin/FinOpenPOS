import { describe, expect, it } from "vitest";
import { emptyAvailabilityActionLabel, nextAvailabilityDate, shiftVisibleWindow } from "@/lib/public-portal/board";
import { addDaysIso, calendarDayHeading, formatClubTime, formatPublicMoney, isUsablePublicDate, longDate, relativeDayLabel, todayInZone, updatedAtLabel } from "@/lib/public-portal/dates";
import { normalizeFacebookUrl } from "@/lib/public-portal/links";
import { clubInfoHref, clubTurnosHref, parseVistaParam } from "@/lib/public-portal/nav";
import { formatPublicPhone, mapsSearchUrl } from "@/lib/public-portal/phone";
import { dayAvailabilityLevel, dayAvailabilityLabel, dayAvailabilityShortLabel } from "@/lib/public-portal/summary";
import { amenityGridClass, parseAmenities, publicCourtCountLabel } from "@/lib/public-portal/amenities";

describe("public portal redesign helpers", () => {
  it("calcula hoy en la zona del complejo", () => {
    const instant = new Date("2026-12-22T02:30:00.000Z");
    expect(todayInZone("America/Argentina/Buenos_Aires", instant)).toBe("2026-12-21");
    expect(todayInZone("UTC", instant)).toBe("2026-12-22");
  });

  it("no restaura fechas pasadas", () => {
    expect(isUsablePublicDate("2026-12-20", "2026-12-21")).toBe(false);
    expect(isUsablePublicDate("2026-12-22", "2026-12-21")).toBe(true);
    expect(relativeDayLabel("2026-12-21", "2026-12-21")).toBe("Hoy");
    expect(relativeDayLabel(addDaysIso("2026-12-21", 1), "2026-12-21")).toBe("Mañana");
    expect(longDate("2026-12-23")).toBe("Miércoles 23 de diciembre");
    expect(calendarDayHeading("2026-12-22", "2026-12-22")).toBe("HOY");
    expect(calendarDayHeading("2026-12-23", "2026-12-22")).toBe("MAÑANA");
    expect(formatPublicMoney(10000)).toBe("$10.000");
  });

  it("muestra la hora de actualización en 24 horas", () => {
    expect(formatClubTime("2026-12-22T00:25:00.000Z", "America/Argentina/Buenos_Aires")).toBe("21:25");
    expect(updatedAtLabel("2026-12-22T00:25:00.000Z", "America/Argentina/Buenos_Aires", new Date("2026-12-22T00:25:20.000Z"))).toBe(
      "Actualizado recién"
    );
    expect(updatedAtLabel("2026-12-22T00:25:00.000Z", "America/Argentina/Buenos_Aires", new Date("2026-12-22T01:30:00.000Z"))).toBe(
      "Actualizado a las 21:25"
    );
  });

  it("conserva fecha, cancha y vista en los enlaces del complejo", () => {
    expect(clubTurnosHref("pcp", { fecha: "2026-12-22", cancha: 4, vista: "grid" })).toBe(
      "/pcp/turnos?fecha=2026-12-22&cancha=4&vista=grilla"
    );
    expect(clubInfoHref("pcp", { fecha: "2026-12-22" })).toBe("/pcp/informacion?fecha=2026-12-22");
    expect(parseVistaParam("grilla")).toBe("grid");
  });

  it("formatea teléfonos y arma un mapa solo con datos suficientes", () => {
    expect(formatPublicPhone("5492923447444")).toBe("(2923) 447444");
    expect(mapsSearchUrl({ address: "Moreno 540" })).toBeNull();
    expect(mapsSearchUrl({ address: "Moreno 540", city: "Puan", province: "Buenos Aires" })).toContain("Moreno");
  });

  it("clasifica baja disponibilidad con el criterio centralizado", () => {
    expect(dayAvailabilityLevel("AVAILABLE", 5)).toBe("available");
    expect(dayAvailabilityLevel("AVAILABLE", 2)).toBe("low");
    expect(dayAvailabilityLevel("FULLY_BOOKED", 0)).toBe("full");
    expect(dayAvailabilityLevel("SCHEDULE_NOT_GENERATED", 0)).toBe("pending");
    expect(dayAvailabilityLabel("low", 1)).toBe("Quedan 1 turno");
    expect(dayAvailabilityShortLabel("available", 1)).toBe("1 libre");
    expect(dayAvailabilityShortLabel("low", 2)).toBe("2 libres");
    expect(dayAvailabilityShortLabel("full", 0)).toBe("Completo");
    expect(dayAvailabilityShortLabel("pending", 0)).toBe("Sin agenda");
    expect(publicCourtCountLabel(2)).toBe("2 canchas");
    expect(amenityGridClass(4)).toContain("lg:grid-cols-4");
    expect(parseAmenities(["torneos", "clases"])).toEqual(["clases", "torneos"]);
  });

  it("normaliza Facebook igual que otros enlaces públicos", () => {
    expect(normalizeFacebookUrl("padelcenterpuan")).toBe("https://facebook.com/padelcenterpuan");
    expect(normalizeFacebookUrl("facebook.com/padelcenterpuan")).toBe("https://facebook.com/padelcenterpuan");
  });

  it("avanza la semana visible y mueve la fecha si queda afuera", () => {
    expect(
      shiftVisibleWindow({
        windowStart: "2026-12-22",
        selectedDate: "2026-12-22",
        today: "2026-12-22",
        direction: 1,
      })
    ).toEqual({ windowStart: "2026-12-29", selectedDate: "2026-12-29" });
    expect(
      shiftVisibleWindow({
        windowStart: "2026-12-29",
        selectedDate: "2026-12-29",
        today: "2026-12-22",
        direction: -1,
      })
    ).toEqual({ windowStart: "2026-12-22", selectedDate: "2026-12-22" });
  });

  it("elige el próximo día disponible sin forzar mañana", () => {
    expect(
      nextAvailabilityDate({
        status: "FULLY_BOOKED",
        date: "2026-12-22",
        today: "2026-12-22",
        nextAvailable: "2026-12-24",
      })
    ).toBe("2026-12-24");
    expect(
      emptyAvailabilityActionLabel({
        status: "FULLY_BOOKED",
        date: "2026-12-22",
        today: "2026-12-22",
        nextAvailable: "2026-12-24",
      })
    ).toBe("Ver próximo día disponible");
    expect(
      nextAvailabilityDate({
        status: "NO_ELIGIBLE_SLOTS",
        date: "2026-12-22",
        today: "2026-12-22",
        nextAvailable: "2026-12-24",
      })
    ).toBe("2026-12-23");
  });
});
