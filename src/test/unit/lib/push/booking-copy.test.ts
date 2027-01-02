import { describe, expect, it } from "vitest";
import {
  bookingCancelledCopy,
  bookingReminderCopy,
  bookingReminderId,
  bookingReservedCopy,
  fixedBookingCancelledCopy,
  minutesUntilBooking,
  playerNotificationCopy,
  shouldSendBookingReminder,
} from "@/lib/push/booking-copy";

const TZ = "America/Argentina/Buenos_Aires";

describe("textos de avisos de turnos", () => {
  const now = new Date("2027-01-02T15:00:00.000Z"); // 12:00 en Buenos Aires

  it("arma la confirmación con hoy, cancha y complejo", () => {
    expect(
      bookingReservedCopy(
        { date: "2027-01-02", startTime: "19:00:00", courtName: "Cancha 2", clubName: "Padel Norte", timeZone: TZ },
        now
      )
    ).toEqual({
      title: "Turno reservado",
      body: "hoy a las 19:00 · Cancha 2 · Padel Norte",
    });
  });

  it("la cancelación no incluye datos de más", () => {
    expect(
      bookingCancelledCopy(
        { date: "2027-01-03", startTime: "20:30", courtName: "Cancha 1", clubName: "Padel Norte", timeZone: TZ },
        now
      ).body
    ).toBe("Se canceló tu turno de mañana a las 20:30 en Padel Norte.");
  });

  it("el recordatorio apunta al horario y al lugar", () => {
    expect(
      bookingReminderCopy({
        date: "2027-01-02",
        startTime: "19:00",
        courtName: "Cancha 3",
        clubName: "Club Sur",
      })
    ).toEqual({
      title: "Tu turno es en un rato",
      body: "19:00 · Cancha 3 · Club Sur",
    });
    expect(bookingReminderId(44, "2027-01-02")).toBe("booking-reminder:44:2027-01-02");
  });

  it("el turno fijo cancelado nombra el día de la semana", () => {
    expect(fixedBookingCancelledCopy({ weekday: 2, startTime: "19:00", clubName: "Padel Norte" }).body).toContain(
      "martes"
    );
  });
});

describe("bandeja de notificaciones", () => {
  it("traduce los avisos de turnos y omite las pruebas", () => {
    expect(playerNotificationCopy("booking-reserved:12:3:2027-01-02:19:00", "booking")?.title).toBe("Turno reservado");
    expect(playerNotificationCopy("booking-cancelled:12:3:2027-01-02:19:00", "booking")?.url).toBe("/mis-turnos");
    expect(playerNotificationCopy("booking-reminder:12:2027-01-02", "booking")?.title).toBe("Recordatorio de turno");
    expect(playerNotificationCopy("pc-test", "test")).toBeNull();
  });
});

describe("ventana del recordatorio", () => {
  it("solo entra si faltan entre 45 y 150 minutos", () => {
    expect(shouldSendBookingReminder(44)).toBe(false);
    expect(shouldSendBookingReminder(45)).toBe(true);
    expect(shouldSendBookingReminder(120)).toBe(true);
    expect(shouldSendBookingReminder(150)).toBe(true);
    expect(shouldSendBookingReminder(151)).toBe(false);
    expect(shouldSendBookingReminder(0)).toBe(false);
  });

  it("calcula los minutos en la zona del complejo", () => {
    const now = new Date("2027-01-02T20:00:00.000Z"); // 17:00 en Buenos Aires
    expect(minutesUntilBooking("2027-01-02", "19:00", TZ, now)).toBe(120);
    expect(minutesUntilBooking("2027-01-02", "16:00", TZ, now)).toBe(-60);
  });
});
