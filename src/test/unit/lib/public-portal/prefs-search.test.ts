import { describe, expect, it } from "vitest";
import { parseAmenities } from "@/lib/public-portal/amenities";
import { allowPublicRequest } from "@/lib/public-portal/rate-limit";
import { defaultPublicPage, publicationState } from "@/lib/public-portal/store";
import { normalizeSearchText } from "@/lib/whatsapp-cloud/conversation/text";

describe("public portal helpers", () => {
  it("busca sin acentos ni mayúsculas", () => {
    expect(normalizeSearchText("Puán")).toBe("puan");
    expect(normalizeSearchText("  Pigüé ")).toBe("pigue");
  });

  it("nace deshabilitada y no listada", () => {
    const page = defaultPublicPage(1);
    expect(page.enabled).toBe(false);
    expect(page.listed).toBe(false);
    expect(page.show_prices).toBe(false);
    expect(page.whatsapp_requests_enabled).toBe(false);
    expect(publicationState(page)).toBe("disabled");
    expect(publicationState({ enabled: true, listed: false })).toBe("unlisted");
  });

  it("acepta solo amenities conocidas", () => {
    expect(parseAmenities(["techada", "inventada", "cantina"])).toEqual(["techada", "cantina"]);
  });

  it("limita consultas públicas por clave", () => {
    const key = `test-${Date.now()}`;
    expect(allowPublicRequest(key, 2, 60_000)).toBe(true);
    expect(allowPublicRequest(key, 2, 60_000)).toBe(true);
    expect(allowPublicRequest(key, 2, 60_000)).toBe(false);
  });
});
