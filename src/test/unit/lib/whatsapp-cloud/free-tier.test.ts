import { describe, expect, it } from "vitest";
import {
  currentQuotaWindow,
  pricingAnalyticsPoints,
  summarizeFreeTierUsage,
  zonedLocalToUtcMs,
} from "@/lib/whatsapp-cloud/free-tier";
import { resolveMessagingTimeZone } from "@/lib/whatsapp-cloud/meta-timezone";

describe("currentQuotaWindow", () => {
  it("arma el mes en America/Argentina/Buenos_Aires y el reinicio el día 1", () => {
    const now = new Date("2026-12-20T19:31:00.000Z");
    const window = currentQuotaWindow(now, "America/Argentina/Buenos_Aires");
    expect(window.year).toBe(2026);
    expect(window.month).toBe(12);
    expect(window.startUnix).toBe(Math.floor(Date.parse("2026-12-01T03:00:00.000Z") / 1000));
    expect(window.resetAtUnix).toBe(Math.floor(Date.parse("2027-01-01T03:00:00.000Z") / 1000));
    expect(window.endUnix).toBe(Math.floor(now.getTime() / 1000));
  });

  it("el 1 a las 00:00 locales ya pertenece al mes nuevo", () => {
    const reset = zonedLocalToUtcMs(2027, 1, 1, 0, 0, 0, "America/Argentina/Buenos_Aires");
    const window = currentQuotaWindow(new Date(reset), "America/Argentina/Buenos_Aires");
    expect(window.month).toBe(1);
    expect(window.year).toBe(2027);
    expect(window.startUnix).toBe(Math.floor(reset / 1000));
  });
});

describe("summarizeFreeTierUsage", () => {
  it("cuenta la cuota gratis, el servicio cobrado y el resto", () => {
    const points = pricingAnalyticsPoints({
      pricing_analytics: {
        data: [
          {
            data_points: [
              { pricing_type: "FREE_CUSTOMER_SERVICE", pricing_category: "SERVICE", volume: 120, cost: 0 },
              { pricing_type: "REGULAR", pricing_category: "SERVICE", volume: 8, cost: 0.4 },
              { pricing_type: "REGULAR", pricing_category: "UTILITY", volume: 3, cost: 0.2 },
              { pricing_type: "FREE_ENTRY_POINT", pricing_category: "SERVICE", volume: 2, cost: 0 },
            ],
          },
        ],
      },
    });
    expect(summarizeFreeTierUsage(points)).toEqual({
      freeLimit: 1000,
      freeUsed: 120,
      freeRemaining: 880,
      paidService: 8,
      paidOther: 3,
      freeEntryPoint: 2,
      delivered: 133,
      cost: 0.6,
    });
  });

  it("no deja restante negativo si Meta informa más de 1.000", () => {
    expect(
      summarizeFreeTierUsage([
        { pricing_type: "FREE_CUSTOMER_SERVICE", pricing_category: "SERVICE", volume: 1004, cost: 0 },
      ]).freeRemaining
    ).toBe(0);
  });
});

describe("resolveMessagingTimeZone", () => {
  it("traduce el timezone_id de Buenos Aires", () => {
    expect(resolveMessagingTimeZone("10")).toEqual({
      timeZone: "America/Argentina/Buenos_Aires",
      fallback: false,
    });
  });

  it("usa respaldo si Meta no manda zona", () => {
    expect(resolveMessagingTimeZone(null).fallback).toBe(true);
  });
});
