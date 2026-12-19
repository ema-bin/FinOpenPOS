import { describe, expect, it } from "vitest";
import {
  buildClubWhatsAppLink,
  clubLinkMessage,
  extractClubCode,
  generatePublicCode,
  isValidPublicCode,
} from "@/lib/whatsapp-cloud/conversation/club-link";
import { detectGlobalCommand } from "@/lib/whatsapp-cloud/conversation/commands";
import { resolvePlayerInClub, sharedFirstName } from "@/lib/whatsapp-cloud/conversation/resolve-club";
import { isServiceWindowOpen, serviceWindowStatus } from "@/lib/whatsapp-cloud/conversation/service-window";
import { isGreeting, normalizeSearchText, parseOptionNumber, truncate } from "@/lib/whatsapp-cloud/conversation/text";
import type { PlayerMatch } from "@/lib/whatsapp-cloud/conversation/types";
import { parseClubWhatsAppSettingsInput } from "@/lib/whatsapp-cloud/club-settings";
import { phoneMatchKey, phonesMatch, phoneSuffixForLookup, waIdToE164 } from "@/lib/whatsapp-cloud/phone";

describe("phoneMatchKey", () => {
  it("unifica los formatos argentinos habituales", () => {
    const formats = [
      "5492914140370",
      "+54 9 291 414-0370",
      "+54 291 414 0370",
      "0291 15-414-0370",
      "(0291) 15 4140370",
      "0291 4140370",
      "291 4140370",
      "2914140370",
      "00 54 9 291 4140370",
    ];
    for (const value of formats) expect(phoneMatchKey(value), value).toBe("542914140370");
  });

  it("áreas de 2 y 4 dígitos (AMBA e interior)", () => {
    expect(phoneMatchKey("11 15-2345-6789")).toBe("541123456789");
    expect(phoneMatchKey("+54 9 11 2345-6789")).toBe("541123456789");
    expect(phoneMatchKey("02923 15-423540")).toBe("542923423540");
    expect(phoneMatchKey("5492923423540")).toBe("542923423540");
  });

  it("no inventa coincidencias cuando el número es incompleto o inválido", () => {
    expect(phoneMatchKey("4140370")).toBeNull();
    expect(phoneMatchKey("15 4140370")).toBeNull();
    expect(phoneMatchKey("")).toBeNull();
    expect(phoneMatchKey(null)).toBeNull();
    expect(phoneMatchKey("abc")).toBeNull();
  });

  it("otros países quedan en E.164", () => {
    expect(phoneMatchKey("+598 94 123 456")).toBe("59894123456");
  });

  it("mismo final pero distinta área no coincide", () => {
    expect(phonesMatch("0291 4140370", "0351 4140370")).toBe(false);
    expect(phonesMatch("0291 15 4140370", "+5492914140370")).toBe(true);
  });

  it("helpers auxiliares", () => {
    expect(waIdToE164("5492914140370")).toBe("+5492914140370");
    expect(phoneSuffixForLookup("542914140370")).toBe("140370");
    expect(phoneSuffixForLookup(null)).toBeNull();
  });
});

describe("búsqueda y texto", () => {
  it("normaliza acentos, mayúsculas, signos y espacios", () => {
    expect(normalizeSearchText("  PUÁN  ")).toBe("puan");
    expect(normalizeSearchText("Pigüé,  Bs.As.")).toBe("pigue bs as");
    expect(normalizeSearchText(null)).toBe("");
  });

  it("saludos y números de opción", () => {
    expect(isGreeting("hola")).toBe(true);
    expect(isGreeting("buenas tardes")).toBe(true);
    expect(isGreeting("hola quiero jugar")).toBe(false);
    expect(parseOptionNumber("2")).toBe(2);
    expect(parseOptionNumber("0")).toBeNull();
    expect(parseOptionNumber("2 personas")).toBeNull();
  });

  it("trunca con elipsis", () => {
    expect(truncate("abcdef", 4)).toBe("abc…");
    expect(truncate("abc", 4)).toBe("abc");
  });
});

describe("comandos globales", () => {
  it("detecta sinónimos", () => {
    expect(detectGlobalCommand("Cambiar complejo")).toBe("change_club");
    expect(detectGlobalCommand("quiero otro club")).toBe("change_club");
    expect(detectGlobalCommand("REINICIAR")).toBe("restart");
    expect(detectGlobalCommand("empezar de nuevo por favor")).toBe("restart");
    expect(detectGlobalCommand("¿Dónde estoy?")).toBe("where");
    expect(detectGlobalCommand("Ayuda")).toBe("help");
    expect(detectGlobalCommand("menú")).toBe("menu");
  });

  it("no confunde palabras sueltas dentro de una frase", () => {
    expect(detectGlobalCommand("qué hay en el menu del buffet")).toBeNull();
    expect(detectGlobalCommand("necesito ayuda con un turno")).toBeNull();
    expect(detectGlobalCommand("Puan")).toBeNull();
  });
});

describe("links y códigos", () => {
  it("genera códigos válidos sin caracteres ambiguos", () => {
    for (let i = 0; i < 50; i++) {
      const code = generatePublicCode();
      expect(isValidPublicCode(code)).toBe(true);
      expect(code).not.toMatch(/[01OI]/);
    }
  });

  it("extrae el código aunque el mensaje esté editado", () => {
    expect(extractClubCode("Hola, quiero jugar en X. [PCP-AB12CD]")).toBe("AB12CD");
    expect(extractClubCode("pcp-ab12cd")).toBe("AB12CD");
    expect(extractClubCode("hola (PCP-AB12CD) mañana")).toBe("AB12CD");
    expect(extractClubCode("pcp club")).toBeNull();
    expect(extractClubCode("xpcp-AB12CD")).toBeNull();
    expect(extractClubCode("PCP-AB")).toBeNull();
  });

  it("link wa.me con el mensaje precargado; sin número central no hay link", () => {
    expect(clubLinkMessage("Padel Center Puan", "AB12CD")).toBe("Hola, quiero jugar en Padel Center Puan. [PCP-AB12CD]");
    const link = buildClubWhatsAppLink("+54 9 2923 42-3540", "Padel Center Puan", "AB12CD");
    expect(link).toBe(
      "https://wa.me/5492923423540?text=Hola%2C%20quiero%20jugar%20en%20Padel%20Center%20Puan.%20%5BPCP-AB12CD%5D"
    );
    expect(buildClubWhatsAppLink("", "X", "AB12CD")).toBeNull();
  });
});

describe("ventana de atención de 24 h", () => {
  const last = "2026-12-18T12:00:00.000Z";
  it("abierta hasta 24 h después del último entrante", () => {
    expect(serviceWindowStatus(last, new Date("2026-12-19T11:59:59.000Z"))).toEqual({
      open: true,
      closesAt: "2026-12-19T12:00:00.000Z",
    });
    expect(isServiceWindowOpen(last, new Date("2026-12-19T12:00:00.000Z"))).toBe(false);
  });
  it("sin mensajes entrantes está cerrada", () => {
    expect(serviceWindowStatus(null)).toEqual({ open: false, closesAt: null });
    expect(serviceWindowStatus("no-es-fecha")).toEqual({ open: false, closesAt: null });
  });
});

describe("resolución del jugador", () => {
  const match = (patch: Partial<PlayerMatch>): PlayerMatch => ({
    playerId: 1,
    clubId: 1,
    firstName: "Emanuel",
    phone: "2914140370",
    status: "active",
    ...patch,
  });

  it("asocia solo con un único jugador activo en el complejo", () => {
    expect(resolvePlayerInClub([match({})], 1)).toEqual({ playerId: 1, firstName: "Emanuel", ambiguous: false });
    expect(resolvePlayerInClub([match({}), match({ playerId: 2 })], 1)).toEqual({
      playerId: null,
      firstName: null,
      ambiguous: true,
    });
    expect(resolvePlayerInClub([match({ status: "inactive" })], 1).playerId).toBeNull();
    expect(resolvePlayerInClub([match({ clubId: 2 })], 1).playerId).toBeNull();
  });

  it("solo saluda por nombre si todos los registros coinciden", () => {
    expect(sharedFirstName([match({}), match({ clubId: 2 })])).toBe("Emanuel");
    expect(sharedFirstName([match({}), match({ clubId: 2, firstName: "Ema" })])).toBeNull();
  });
});

describe("configuración de WhatsApp del complejo", () => {
  it("valida y normaliza", () => {
    expect(
      parseClubWhatsAppSettingsInput({
        enabled: true,
        publiclyListed: true,
        publicName: "  Padel   Center ",
        city: " Puán ",
        province: "Buenos Aires",
      })
    ).toEqual({
      ok: true,
      value: {
        enabled: true,
        publiclyListed: true,
        publicName: "Padel Center",
        city: "Puán",
        province: "Buenos Aires",
        adminWhatsappPhone: null,
        availabilityEnabled: true,
        bookingsEnabled: false,
        myBookingsEnabled: true,
        cancellationsEnabled: false,
        showPrices: true,
        minBookingNoticeMinutes: 30,
        minCancelNoticeMinutes: 720,
        maxFutureBookings: 3,
        allowNewPlayers: true,
        courtsMode: "all",
        courtIds: [],
      },
    });
  });

  it("no permite listar sin habilitar ni sin localidad", () => {
    expect(parseClubWhatsAppSettingsInput({ enabled: false, publiclyListed: true, city: "Puan", province: "Buenos Aires" }).ok).toBe(false);
    expect(parseClubWhatsAppSettingsInput({ enabled: true, publiclyListed: true, city: "", province: "Buenos Aires" }).ok).toBe(false);
    expect(parseClubWhatsAppSettingsInput({ enabled: true, publiclyListed: false, province: "Narnia" }).ok).toBe(false);
    expect(parseClubWhatsAppSettingsInput(null).ok).toBe(false);
  });

  it("habilitado sin listar es válido (solo por link)", () => {
    const result = parseClubWhatsAppSettingsInput({ enabled: true, publiclyListed: false });
    expect(result).toEqual({
      ok: true,
      value: {
        enabled: true,
        publiclyListed: false,
        publicName: null,
        city: null,
        province: null,
        adminWhatsappPhone: null,
        availabilityEnabled: true,
        bookingsEnabled: false,
        myBookingsEnabled: true,
        cancellationsEnabled: false,
        showPrices: true,
        minBookingNoticeMinutes: 30,
        minCancelNoticeMinutes: 720,
        maxFutureBookings: 3,
        allowNewPlayers: true,
        courtsMode: "all",
        courtIds: [],
      },
    });
  });
});
