import { describe, expect, it } from "vitest";
import {
  configuredPublicWhatsapp,
  publicWhatsAppDigits,
  publicWhatsAppUrl,
  reservationRequestMessage,
} from "@/lib/public-portal/whatsapp";

describe("public whatsapp", () => {
  it("normaliza un celular argentino al formato internacional", () => {
    expect(publicWhatsAppDigits("2923 15 123456")).toBe("5492923123456");
    expect(publicWhatsAppDigits("+54 9 2923 12-3456")).toBe("5492923123456");
  });

  it("arma un enlace wa.me con el mensaje codificado", () => {
    const message = reservationRequestMessage({
      courtName: "Cancha 1",
      dateLabel: "lunes 21 de diciembre",
      startTime: "20:00",
      endTime: "21:30",
    });
    expect(message).toContain("Cancha 1");
    expect(message).toContain("20:00 a 21:30");
    const url = publicWhatsAppUrl({ phone: "292315123456", message });
    expect(url).toMatch(/^https:\/\/wa\.me\/5492923123456\?text=/);
    expect(url).toContain(encodeURIComponent("Hola, quisiera reservar la Cancha 1"));
  });

  it("usa el primer WhatsApp configurado que se pueda abrir", () => {
    expect(configuredPublicWhatsapp("", "2923 15 123456", "2915 73-0917")).toBe("2923 15 123456");
    expect(configuredPublicWhatsapp(null, null, "")).toBeNull();
  });

  it("no arma enlace si no hay teléfono", () => {
    expect(publicWhatsAppUrl({ phone: "", message: "Hola" })).toBeNull();
  });
});
