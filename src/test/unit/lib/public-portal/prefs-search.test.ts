import { describe, expect, it } from "vitest";
import { parseAmenities } from "@/lib/public-portal/amenities";
import { normalizeInstagramUrl, normalizeWebsiteUrl } from "@/lib/public-portal/links";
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

  it("guarda Instagram aunque venga como usuario o sin https", () => {
    expect(normalizeInstagramUrl("@padelcenter")).toBe("https://instagram.com/padelcenter");
    expect(normalizeInstagramUrl("instagram.com/padelcenter")).toBe("https://instagram.com/padelcenter");
    expect(normalizeWebsiteUrl("padelcenterpuan.com.ar")).toBe("https://padelcenterpuan.com.ar/");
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
