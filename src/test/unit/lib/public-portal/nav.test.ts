import { describe, expect, it } from "vitest";
import {
  clubNavLocation,
  clubNavLocationMatches,
  navFromUrlParams,
  resolveClubNav,
  sameClubNav,
} from "@/lib/public-portal/nav";

const today = "2026-12-22";
const courts = [1, 2];

describe("public club nav resolution", () => {
  it("usa solo la URL en el primer render para coincidir con el servidor", () => {
    expect(navFromUrlParams({ fecha: null, cancha: null, vista: null }, today, courts)).toEqual({
      fecha: null,
      cancha: null,
      vista: null,
    });
    expect(navFromUrlParams({ fecha: "2026-12-24", cancha: "2", vista: "grilla" }, today, courts)).toEqual({
      fecha: "2026-12-24",
      cancha: 2,
      vista: "grid",
    });
  });

  it("prioriza la URL, después la sesión y al final la preferencia de vista", () => {
    expect(
      resolveClubNav({
        url: { fecha: null, cancha: null, vista: null },
        stored: { fecha: "2026-12-24", cancha: 1, vista: "available" },
        prefVista: "grid",
        today,
        courtIds: courts,
      })
    ).toEqual({ fecha: "2026-12-24", cancha: 1, vista: "available" });

    expect(
      resolveClubNav({
        url: { fecha: null, cancha: null, vista: null },
        stored: { fecha: null, cancha: null, vista: null },
        prefVista: "grid",
        today,
        courtIds: courts,
      })
    ).toEqual({ fecha: null, cancha: null, vista: "grid" });

    expect(
      resolveClubNav({
        url: { fecha: "2026-12-23", cancha: "2", vista: "disponibles" },
        stored: { fecha: "2026-12-24", cancha: 1, vista: "grid" },
        prefVista: "grid",
        today,
        courtIds: courts,
      })
    ).toEqual({ fecha: "2026-12-23", cancha: 2, vista: "available" });
  });

  it("no considera equivalentes una URL vacía y la URL canónica con fecha y vista", () => {
    const state = { fecha: null, cancha: null, vista: "grid" as const };
    expect(clubNavLocation("/pcp/turnos", state, today)).toBe("/pcp/turnos?fecha=2026-12-22&vista=grilla");
    expect(clubNavLocationMatches("/pcp/turnos", "", state, today)).toBe(false);
    expect(clubNavLocationMatches("/pcp/turnos", "?fecha=2026-12-22&vista=grilla", state, today)).toBe(true);
    expect(sameClubNav(state, { fecha: null, cancha: null, vista: "grid" })).toBe(true);
  });
});
