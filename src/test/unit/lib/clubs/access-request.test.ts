import { describe, expect, it } from "vitest";
import { isOpenAccessRequest, parseAccessRequest } from "@/lib/clubs/access-request";

describe("solicitud de acceso", () => {
  it("acepta el formulario vacío y recorta los textos", () => {
    expect(parseAccessRequest({})).toEqual({
      ok: true,
      value: {
        courtsRequested: null,
        limitsToExpand: null,
        features: null,
        comments: null,
        contact: null,
        capabilityKey: null,
      },
    });
    expect(parseAccessRequest({ courtsRequested: "6", comments: "  más canchas  " })).toMatchObject({
      ok: true,
      value: { courtsRequested: 6, comments: "más canchas" },
    });
  });

  it("guarda la clave cuando la solicitud nace de un tope", () => {
    expect(parseAccessRequest({ capabilityKey: "courts" })).toMatchObject({
      ok: true,
      value: { capabilityKey: "courts" },
    });
    expect(parseAccessRequest({ capabilityKey: "Canchas" }).ok).toBe(false);
  });

  it("rechaza una cantidad de canchas inválida", () => {
    expect(parseAccessRequest({ courtsRequested: -1 }).ok).toBe(false);
    expect(parseAccessRequest({ courtsRequested: 1.5 }).ok).toBe(false);
  });

  it("una solicitud pendiente, en revisión o contactada sigue abierta", () => {
    expect(isOpenAccessRequest("pending")).toBe(true);
    expect(isOpenAccessRequest("in_review")).toBe(true);
    expect(isOpenAccessRequest("contacted")).toBe(true);
    expect(isOpenAccessRequest("approved")).toBe(false);
    expect(isOpenAccessRequest("cancelled")).toBe(false);
  });
});
