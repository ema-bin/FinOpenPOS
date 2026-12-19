import { describe, expect, it, vi } from "vitest";
import type { AvailabilityResult, AvailabilitySlot } from "@/lib/court-availability";
import type {
  BookingDesk,
  CancelBookingResult,
  ClubBookingSettings,
  ConfirmBookingInput,
  ConfirmBookingResult,
  PlayerBooking,
} from "@/lib/whatsapp-cloud/booking-desk";
import { COPY } from "@/lib/whatsapp-cloud/conversation/copy";
import { handleConversationalMessage } from "@/lib/whatsapp-cloud/conversation/pipeline";
import type { OutboundReply } from "@/lib/whatsapp-cloud/conversation/types";
import type { ParsedInboundMessage, SendTextResult } from "@/lib/whatsapp-cloud/types";
import { FakeDirectory, FakeStore, sequentialNonce } from "./fakes";

const USER = "5492914140370";
const START = new Date("2026-12-19T15:00:00.000Z");

const settings = (patch: Partial<ClubBookingSettings> = {}): ClubBookingSettings => ({
  clubId: 1,
  enabled: true,
  availabilityEnabled: true,
  bookingsEnabled: true,
  myBookingsEnabled: true,
  cancellationsEnabled: true,
  showPrices: true,
  minBookingNoticeMinutes: 30,
  minCancelNoticeMinutes: 720,
  maxFutureBookings: 3,
  allowNewPlayers: true,
  enabledCourtIds: null,
  adminWhatsappPhone: "5492923123456",
  reservationContact: null,
  timeZone: "America/Argentina/Buenos_Aires",
  publicName: "Padel Center Puan",
  openTime: "10:00",
  closeTime: "01:00",
  overnight: true,
  occupancyStart: "10:00",
  occupancyEnd: "01:00",
  ...patch,
});

const slot = (patch: Partial<AvailabilitySlot> = {}): AvailabilitySlot => ({
  id: 50,
  clubId: 1,
  courtId: 1,
  courtName: "Cancha 1",
  date: "2026-12-20",
  startTime: "20:00",
  endTime: "21:30",
  durationMinutes: 90,
  pricePerPlayer: 9000,
  priceTotal: 36000,
  currency: "ARS",
  ...patch,
});

class FakeDesk implements BookingDesk {
  club = settings();
  slots: AvailabilitySlot[] = [slot()];
  status: AvailabilityResult["status"] = "AVAILABLE";
  bookings: PlayerBooking[] = [];
  confirms: ConfirmBookingInput[] = [];
  cancels = 0;
  writes = 0;
  taken = false;
  players = new Map<number, "active" | "inactive">([[100, "active"]]);

  async settings() {
    return this.club;
  }
  async availability(): Promise<AvailabilityResult> {
    return {
      status: this.status,
      clubId: 1,
      date: "2026-12-20",
      slots: this.status === "AVAILABLE" ? this.slots : [],
      page: { offset: 0, limit: 8, total: this.slots.length },
    };
  }
  async generatedDates() {
    return ["2026-12-20", "2026-12-21"];
  }
  async slot(_clubId: number, slotId: number) {
    return this.slots.find((item) => item.id === slotId) ?? null;
  }
  async listBookings() {
    return this.bookings;
  }
  async confirm(input: ConfirmBookingInput): Promise<ConfirmBookingResult> {
    this.confirms.push(input);
    if (this.taken) return { ok: false, code: "taken" };
    this.writes += 1;
    this.bookings.push({
      slotId: input.slotId,
      clubId: 1,
      courtName: "Cancha 1",
      date: "2026-12-20",
      startTime: "20:00",
      endTime: "21:30",
      source: "manual",
      channel: "whatsapp",
      responsiblePlayerId: input.playerId ?? 200,
    });
    this.slots = [];
    this.status = "FULLY_BOOKED";
    return { ok: true, duplicate: false, slotId: input.slotId, playerId: input.playerId ?? 200 };
  }
  async cancel(): Promise<CancelBookingResult> {
    this.cancels += 1;
    this.bookings = [];
    return { ok: true, duplicate: false };
  }
  async playerStatus(_clubId: number, playerId: number) {
    return this.players.get(playerId) ?? "missing";
  }
  async phoneMatchCount() {
    return 1;
  }
}

let seq = 0;

function setup(desk: FakeDesk, players: Array<{ id: number; clubId: number; firstName: string; phone: string }> = []) {
  const store = new FakeStore();
  const directory = new FakeDirectory(
    [{ id: 1, name: "Padel Center Puan", city: "Puan", province: "Buenos Aires", code: "AB12CD" }],
    players
  );
  const sent: OutboundReply[] = [];
  const newNonce = sequentialNonce();
  const deps = () => ({
    store,
    directory,
    booking: desk,
    phoneNumberId: "central",
    accessToken: "token",
    contextTtlMinutes: 30,
    now: () => START,
    newNonce,
    sendReply: vi.fn(async ({ reply }: { reply: OutboundReply }): Promise<SendTextResult> => {
      sent.push(reply);
      return { ok: true, waMessageId: `out.${sent.length}`, httpStatus: 200 };
    }),
  });
  async function say(text: string, replyId?: string) {
    seq += 1;
    const message: ParsedInboundMessage = {
      phoneNumberId: "central",
      displayPhoneNumber: "5492923423540",
      waMessageId: `in.${seq}`,
      fromWaId: USER,
      type: replyId ? "interactive" : "text",
      textBody: text,
      replyId: replyId ?? null,
      timestamp: String(Math.floor(START.getTime() / 1000)),
      contactName: "Ema",
    };
    const before = sent.length;
    await handleConversationalMessage(message, deps());
    return sent.slice(before);
  }
  return { say, store, sent };
}

function textOf(replies: OutboundReply[]) {
  return replies.map((reply) => reply.body).join("\n");
}

function button(replies: OutboundReply[], title: string) {
  for (const reply of replies) {
    if (reply.kind === "buttons") {
      const found = reply.buttons.find((item) => item.title === title || item.title.startsWith(title));
      if (found) return found.id;
    }
    if (reply.kind === "list") {
      const found = reply.rows.find((item) => item.title === title || item.title.startsWith(title));
      if (found) return found.id;
    }
  }
  throw new Error(`no está ${title}: ${textOf(replies)}`);
}

const PLAYER = { id: 100, clubId: 1, firstName: "Emanuel", phone: "0291 15-414-0370" };

describe("etapa 3 · reservas por WhatsApp", () => {
  it("después de elegir complejo muestra el menú y no crea jugadores", async () => {
    const desk = new FakeDesk();
    const t = setup(desk);
    await t.say("Hola, quiero jugar en Padel Center Puan. [PCP-AB12CD]");
    const menu = await t.say("menú");
    expect(textOf(menu)).toContain("¿Qué querés hacer?");
    expect(desk.writes).toBe(0);
  });

  it("consulta disponibilidad sin registrarse y no ofrece confirmar si las reservas están apagadas", async () => {
    const desk = new FakeDesk();
    desk.club = settings({ bookingsEnabled: false });
    const t = setup(desk);
    await t.say("Hola, quiero jugar en Padel Center Puan. [PCP-AB12CD]");
    const ask = await t.say("disponibilidad");
    const day = await t.say("Mañana", button(ask, "Mañana"));
    expect(button(day, "20:00")).toBeTruthy();
    expect(textOf(day)).toContain("Para reservar, contactá a la administración");
    const pick = await t.say("1");
    expect(textOf(pick)).toContain("wa.me/5492923123456");
    expect(desk.writes).toBe(0);
  });

  it("un día con muchos turnos entra en un solo mensaje", async () => {
    const desk = new FakeDesk();
    desk.club = settings({ bookingsEnabled: false });
    desk.slots = ["13:00", "14:30", "16:00", "17:30", "19:00", "20:30", "22:00"].flatMap((startTime, index) => [
      slot({ id: index * 2 + 1, courtId: 1, courtName: "C1", startTime }),
      slot({ id: index * 2 + 2, courtId: 2, courtName: "C2", startTime }),
    ]);
    const t = setup(desk);
    await t.say("Hola, quiero jugar en Padel Center Puan. [PCP-AB12CD]");
    const ask = await t.say("disponibilidad");
    const day = await t.say("Mañana", button(ask, "Mañana"));
    expect(day).toHaveLength(1);
    expect(textOf(day)).toContain("1. 13:00 | C1, C2");
    expect(textOf(day)).toContain("7. 22:00 | C1, C2");
    expect(textOf(day)).toContain("8. Otra fecha");
    expect(textOf(day)).not.toContain("Ver más horarios");
    const courts = await t.say("7");
    expect(textOf(courts)).toContain("¿Qué cancha querés para las 22:00?");
    expect(button(courts, "C2")).toBeTruthy();
    const pick = await t.say("2", button(courts, "C2"));
    expect(textOf(pick)).toContain("wa.me/5492923123456");
    expect(desk.writes).toBe(0);
  });

  it("agenda no generada deriva al complejo y no inventa horarios", async () => {
    const desk = new FakeDesk();
    desk.status = "SCHEDULE_NOT_GENERATED";
    desk.slots = [];
    const t = setup(desk, [PLAYER]);
    await t.say("Hola");
    await t.say("Continuar acá");
    const ask = await t.say("reservar");
    const day = await t.say("Mañana", button(ask, "Mañana"));
    expect(textOf(day)).toContain("Todavía no tenemos habilitada la agenda");
    expect(textOf(day)).toContain("wa.me/5492923123456");
    expect(desk.writes).toBe(0);
  });

  it("reserva de un jugador existente pide confirmación y no duplica", async () => {
    const desk = new FakeDesk();
    const t = setup(desk, [PLAYER]);
    await t.say("Hola");
    await t.say("Continuar acá");
    const ask = await t.say("reservar");
    const day = await t.say("Mañana", button(ask, "Mañana"));
    const chosen = await t.say("20:00 | Cancha 1", button(day, "20:00"));
    expect(textOf(chosen)).toContain("Confirmá tu reserva");
    expect(textOf(chosen)).toContain("$9.000 por jugador");
    expect(desk.writes).toBe(0);
    const done = await t.say("Confirmar reserva", button(chosen, "Confirmar reserva"));
    expect(textOf(done)).toContain("Reserva confirmada");
    expect(desk.writes).toBe(1);
    expect(desk.confirms[0].playerId).toBe(100);
  });

  it("si el horario se ocupó, avisa y no confirma", async () => {
    const desk = new FakeDesk();
    desk.taken = true;
    const t = setup(desk, [PLAYER]);
    await t.say("Hola");
    await t.say("Continuar acá");
    const ask = await t.say("reservar");
    const day = await t.say("Mañana", button(ask, "Mañana"));
    const chosen = await t.say("1", button(day, "20:00"));
    const done = await t.say("Confirmar reserva", button(chosen, "Confirmar reserva"));
    expect(textOf(done)).toContain("acaba de ser reservado");
    expect(desk.bookings).toHaveLength(0);
  });

  it("cancelar durante la reserva abandona el flujo y no cancela una reserva existente", async () => {
    const desk = new FakeDesk();
    desk.bookings.push({
      slotId: 77,
      clubId: 1,
      courtName: "Cancha 2",
      date: "2026-12-22",
      startTime: "18:00",
      endTime: "19:30",
      source: "manual",
      channel: "whatsapp",
      responsiblePlayerId: 100,
    });
    const t = setup(desk, [PLAYER]);
    await t.say("Hola");
    await t.say("Continuar acá");
    await t.say("reservar");
    const left = await t.say("cancelar");
    expect(textOf(left)).toContain(COPY.flowAbandoned);
    expect(desk.cancels).toBe(0);
    expect(desk.bookings).toHaveLength(1);
  });

  it("cancelar una reserva propia pide una segunda confirmación", async () => {
    const desk = new FakeDesk();
    desk.bookings.push({
      slotId: 77,
      clubId: 1,
      courtName: "Cancha 1",
      date: "2026-12-22",
      startTime: "18:00",
      endTime: "19:30",
      source: "manual",
      channel: "whatsapp",
      responsiblePlayerId: 100,
    });
    const t = setup(desk, [PLAYER]);
    await t.say("Hola");
    await t.say("Continuar acá");
    const list = await t.say("mis reservas");
    const detail = await t.say("1", button(list, "Martes"));
    const ask = await t.say("Sí, cancelar", button(detail, "Sí, cancelar"));
    expect(textOf(ask)).toContain("¿Seguro que querés cancelar");
    expect(desk.cancels).toBe(0);
    const done = await t.say("Sí, cancelar", button(ask, "Sí, cancelar"));
    expect(textOf(done)).toContain("cancelada");
    expect(desk.cancels).toBe(1);
  });

  it("jugador nuevo se registra recién al confirmar", async () => {
    const desk = new FakeDesk();
    desk.phoneMatchCount = async () => 0;
    const t = setup(desk);
    await t.say("Hola, quiero jugar en Padel Center Puan. [PCP-AB12CD]");
    const ask = await t.say("reservar");
    const day = await t.say("Mañana", button(ask, "Mañana"));
    const nameAsk = await t.say("1", button(day, "20:00"));
    expect(textOf(nameAsk)).toContain("nombre y apellido");
    const check = await t.say("Juan Pérez");
    expect(textOf(check)).toContain("Juan Pérez");
    expect(desk.writes).toBe(0);
    const confirm = await t.say("Confirmar", button(check, "Confirmar"));
    const done = await t.say("Confirmar reserva", button(confirm, "Confirmar reserva"));
    expect(textOf(done)).toContain("Reserva confirmada");
    expect(desk.confirms[0]).toMatchObject({ playerId: null, firstName: "Juan", lastName: "Pérez" });
  });
});
