import { describe, expect, it, vi } from "vitest";
import { loadWhatsAppUsage } from "@/lib/whatsapp-cloud/usage";

describe("loadWhatsAppUsage", () => {
  it("arma la cuota del mes con timezone y pricing_analytics de Meta", async () => {
    const fetchImpl = vi.fn(async (url: string) => {
      const href = decodeURIComponent(String(url));
      if (href.includes("pricing_analytics")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            pricing_analytics: {
              data: [
                {
                  data_points: [
                    {
                      pricing_type: "FREE_CUSTOMER_SERVICE",
                      pricing_category: "SERVICE",
                      volume: 42,
                      cost: 0,
                    },
                  ],
                },
              ],
            },
          }),
        };
      }
      if (href.includes("/222")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            display_phone_number: "5492923423540",
            quality_rating: "GREEN",
            whatsapp_business_manager_messaging_limit: "TIER_250",
          }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ id: "111", timezone_id: "10", currency: "USD" }),
      };
    });

    const usage = await loadWhatsAppUsage({
      wabaId: "111",
      phoneNumberId: "222",
      displayPhoneNumber: "+54 9 2923 42-3540",
      accessToken: "token",
      now: new Date("2026-12-20T19:31:00.000Z"),
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    expect(usage.freeUsed).toBe(42);
    expect(usage.freeRemaining).toBe(958);
    expect(usage.timeZone).toBe("America/Argentina/Buenos_Aires");
    expect(usage.messagingLimit).toBe("TIER_250");
    expect(usage.resetAtUnix).toBe(Math.floor(Date.parse("2027-01-01T03:00:00.000Z") / 1000));
    const analyticsUrl = fetchImpl.mock.calls.map((call) => String(call[0])).find((url) => url.includes("pricing_analytics"));
    expect(analyticsUrl).toContain("phone_numbers");
    expect(analyticsUrl).toContain("5492923423540");
  });
});
