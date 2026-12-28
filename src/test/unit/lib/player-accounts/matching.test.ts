import { describe, expect, it } from "vitest";
import { matchPlayersForLink, type MatchPlayer } from "@/lib/player-accounts/matching";

const base: MatchPlayer = {
  id: 1,
  clubId: 10,
  firstName: "Emanuel",
  lastName: "Miranda",
  phone: "2923123456",
  phoneE164: "+5492923123456",
  category: "6ta",
  femaleCategory: null,
  status: "active",
  activeLinkUserId: null,
};

describe("matchPlayersForLink", () => {
  it("caso A: teléfono único y nombre compatible queda en revisión", () => {
    const result = matchPlayersForLink({
      clubId: 10,
      firstName: "Emanuel",
      lastName: "Miranda",
      phone: "2923123456",
      phoneVerified: true,
      players: [base],
    });
    expect(result.case).toBe("A");
    expect(result.publicMessage).not.toMatch(/Emanuel|Miranda|2923/);
  });

  it("caso B: teléfono coincidente y nombre distinto", () => {
    const result = matchPlayersForLink({
      clubId: 10,
      firstName: "Juan",
      lastName: "Perez",
      phone: "2923123456",
      phoneVerified: true,
      players: [base],
    });
    expect(result.case).toBe("B");
  });

  it("caso C: dos fichas con el mismo teléfono", () => {
    const result = matchPlayersForLink({
      clubId: 10,
      firstName: "Emanuel",
      lastName: "Miranda",
      phone: "2923123456",
      phoneVerified: true,
      players: [base, { ...base, id: 2, firstName: "Ana" }],
    });
    expect(result.case).toBe("C");
  });

  it("caso F: ficha ya vinculada", () => {
    const result = matchPlayersForLink({
      clubId: 10,
      firstName: "Emanuel",
      lastName: "Miranda",
      phone: "2923123456",
      phoneVerified: true,
      players: [{ ...base, activeLinkUserId: "other" }],
    });
    expect(result.case).toBe("F");
  });

  it("caso G: sin coincidencias no revela datos", () => {
    const result = matchPlayersForLink({
      clubId: 10,
      firstName: "Luis",
      lastName: "Gomez",
      phone: "2915550000",
      phoneVerified: true,
      players: [base],
    });
    expect(result.case).toBe("G");
    expect(result.candidateIds).toEqual([]);
  });

  it("confirmación: teléfono único + nombre compatible + email verificado se muestra para confirmar", () => {
    const result = matchPlayersForLink({
      clubId: 10,
      firstName: "Emanuel",
      lastName: "Miranda",
      phone: "2923123456",
      phoneVerified: false,
      emailVerified: true,
      allowAutoLink: true,
      players: [base],
    });
    expect(result.case).toBe("B");
    expect(result.confirmPlayerId).toBe(1);
  });

  it("confirmación: nombre completo exacto y único, sin teléfono en la cuenta", () => {
    const result = matchPlayersForLink({
      clubId: 10,
      firstName: "emanuel",
      lastName: "MIRANDA",
      phone: null,
      phoneVerified: false,
      emailVerified: true,
      allowAutoLink: true,
      players: [base],
    });
    expect(result.confirmPlayerId).toBe(1);
  });

  it("sin auto si el nombre exacto está duplicado", () => {
    const result = matchPlayersForLink({
      clubId: 10,
      firstName: "Emanuel",
      lastName: "Miranda",
      phone: null,
      phoneVerified: false,
      emailVerified: true,
      allowAutoLink: true,
      players: [base, { ...base, id: 2, phone: "2914000000", phoneE164: "+5492914000000" }],
    });
    expect(result.confirmPlayerId).toBeNull();
    expect(result.candidateIds).toEqual([1, 2]);
  });

  it("sin auto si el teléfono coincide pero el nombre no", () => {
    const result = matchPlayersForLink({
      clubId: 10,
      firstName: "Juan",
      lastName: "Perez",
      phone: "2923123456",
      phoneVerified: false,
      emailVerified: true,
      allowAutoLink: true,
      players: [base],
    });
    expect(result.confirmPlayerId).toBeNull();
  });
});
