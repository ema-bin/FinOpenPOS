import { graphRequest } from "@/lib/whatsapp-cloud/graph";
import {
  currentQuotaWindow,
  digitsPhone,
  pricingAnalyticsPoints,
  summarizeFreeTierUsage,
  type FreeTierUsage,
} from "@/lib/whatsapp-cloud/free-tier";
import { resolveMessagingTimeZone } from "@/lib/whatsapp-cloud/meta-timezone";

export type WhatsAppUsageSnapshot = FreeTierUsage & {
  wabaId: string;
  phoneNumberId: string;
  displayPhoneNumber: string | null;
  currency: string | null;
  qualityRating: string | null;
  messagingLimit: string | null;
  timeZone: string;
  timeZoneFallback: boolean;
  periodStartUnix: number;
  periodEndUnix: number;
  resetAtUnix: number;
  year: number;
  month: number;
  approximate: true;
};

type WabaFields = {
  id?: string;
  name?: string;
  timezone_id?: string | number;
  currency?: string;
};

type PhoneFields = {
  display_phone_number?: string;
  quality_rating?: string;
  whatsapp_business_manager_messaging_limit?: string;
};

function pricingFields(start: number, end: number, phone: string | null): string {
  const parts = [
    `pricing_analytics.start(${start}).end(${end}).granularity(DAILY)`,
    ".metric_types(VOLUME,COST)",
    ".dimensions(PRICING_CATEGORY,PRICING_TYPE,PHONE)",
  ];
  if (phone) parts.push(`.phone_numbers([${phone}])`);
  return parts.join("");
}

export async function loadWhatsAppUsage(input: {
  wabaId: string;
  phoneNumberId: string;
  displayPhoneNumber: string | null;
  accessToken: string;
  now?: Date;
  fetchImpl?: typeof fetch;
}): Promise<WhatsAppUsageSnapshot> {
  const now = input.now ?? new Date();
  const waba = await graphRequest<WabaFields>({
    path: encodeURIComponent(input.wabaId),
    accessToken: input.accessToken,
    searchParams: { fields: "name,timezone_id,currency" },
    fetchImpl: input.fetchImpl,
  });
  if (!waba.ok) {
    throw new Error(waba.error);
  }

  const zone = resolveMessagingTimeZone(waba.data.timezone_id);
  const window = currentQuotaWindow(now, zone.timeZone);
  const phoneDigits = digitsPhone(input.displayPhoneNumber);

  const phone = await graphRequest<PhoneFields>({
    path: encodeURIComponent(input.phoneNumberId),
    accessToken: input.accessToken,
    searchParams: {
      fields: "display_phone_number,quality_rating,whatsapp_business_manager_messaging_limit",
    },
    fetchImpl: input.fetchImpl,
  });

  let analytics = await graphRequest<unknown>({
    path: encodeURIComponent(input.wabaId),
    accessToken: input.accessToken,
    searchParams: { fields: pricingFields(window.startUnix, window.endUnix, phoneDigits || null) },
    fetchImpl: input.fetchImpl,
  });
  if (!analytics.ok && phoneDigits) {
    analytics = await graphRequest<unknown>({
      path: encodeURIComponent(input.wabaId),
      accessToken: input.accessToken,
      searchParams: { fields: pricingFields(window.startUnix, window.endUnix, null) },
      fetchImpl: input.fetchImpl,
    });
  }
  if (!analytics.ok) {
    throw new Error(analytics.error);
  }

  const usage = summarizeFreeTierUsage(pricingAnalyticsPoints(analytics.data));
  return {
    ...usage,
    wabaId: input.wabaId,
    phoneNumberId: input.phoneNumberId,
    displayPhoneNumber:
      (phone.ok ? phone.data.display_phone_number : null) ?? input.displayPhoneNumber,
    currency: waba.data.currency?.trim() || null,
    qualityRating: phone.ok ? phone.data.quality_rating ?? null : null,
    messagingLimit: phone.ok ? phone.data.whatsapp_business_manager_messaging_limit ?? null : null,
    timeZone: zone.timeZone,
    timeZoneFallback: zone.fallback,
    periodStartUnix: window.startUnix,
    periodEndUnix: window.endUnix,
    resetAtUnix: window.resetAtUnix,
    year: window.year,
    month: window.month,
    approximate: true,
  };
}
