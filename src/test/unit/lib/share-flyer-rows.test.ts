import { describe, expect, it } from "vitest";
import { balancedTimeRows } from "@/components/court-slots/CourtAvailabilityShare";

describe("filas de horarios del flier", () => {
  it("reparte cinco horarios en tres y dos", () => {
    expect(balancedTimeRows(5, 4)).toEqual([3, 2]);
  });

  it("no deja una fila de uno si se pueden emparejar", () => {
    expect(balancedTimeRows(4, 3)).toEqual([2, 2]);
    expect(balancedTimeRows(7, 4)).toEqual([4, 3]);
  });

  it("deja una sola fila cuando entran todos", () => {
    expect(balancedTimeRows(3, 4)).toEqual([3]);
  });
});
