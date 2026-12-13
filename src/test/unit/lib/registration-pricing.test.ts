import { describe, expect, it } from "vitest";
import { computePlayerRegistrationAmount, type PlayerPricingInput } from "@/lib/registration-pricing";

function input(overrides: Partial<PlayerPricingInput> = {}): PlayerPricingInput {
  return {
    registrationFee: 1000,
    tournament: {
      is_puntuable: true,
      is_category_specific: true,
      is_suma_13_damas: false,
      category_id: 1,
    },
    player: { category_id: 1, female_category_id: null },
    settings: { puntuable_lower_category_discount_percent: 20 },
    isRegistrationFree: false,
    applyRegistrationDiscount: false,
    categoryOrders: new Map([
      [1, 3],
      [2, 1],
    ]),
    tournamentCategoryType: "libre",
    ...overrides,
  };
}

describe("computePlayerRegistrationAmount", () => {
  it("cobra la cuota completa si no hay descuento", () => {
    const result = computePlayerRegistrationAmount(input());
    expect(result.amount_due).toBe(1000);
    expect(result.pricing_reason).toBeNull();
  });

  it("aplica el descuento automático de categoría inferior", () => {
    const result = computePlayerRegistrationAmount(
      input({ player: { category_id: 2, female_category_id: null } })
    );
    expect(result.amount_due).toBe(800);
    expect(result.pricing_reason).toBe("Descuento 20% (categoría inferior al torneo)");
  });

  it("aplica el mismo porcentaje a mano aunque el jugador no califique", () => {
    const result = computePlayerRegistrationAmount(input({ applyRegistrationDiscount: true }));
    expect(result.amount_due).toBe(800);
    expect(result.pricing_reason).toBe("Descuento 20% (manual)");
    expect(result.rules_amount_due).toBe(1000);
    expect(result.rules_pricing_reason).toBeNull();
  });

  it("el gratis manual deja la cuota en cero y conserva el monto de la regla", () => {
    const result = computePlayerRegistrationAmount(
      input({
        player: { category_id: 2, female_category_id: null },
        isRegistrationFree: true,
        applyRegistrationDiscount: true,
      })
    );
    expect(result.amount_due).toBe(0);
    expect(result.pricing_reason).toBe("Inscripción gratis (manual)");
    expect(result.rules_amount_due).toBe(800);
  });
});
