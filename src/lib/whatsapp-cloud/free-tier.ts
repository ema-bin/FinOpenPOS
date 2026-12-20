/** Cuota mensual de mensajes de servicio gratis de WhatsApp Cloud API, vigente desde el 1 oct 2026. */
export const FREE_SERVICE_MESSAGES_PER_MONTH = 1000;

export type PricingAnalyticsPoint = {
  start?: number;
  end?: number;
  volume?: number;
  cost?: number;
  pricing_type?: string;
  pricing_category?: string;
  phone_number?: string;
  country?: string;
};

export type FreeTierUsage = {
  freeLimit: number;
  freeUsed: number;
  freeRemaining: number;
  paidService: number;
  paidOther: number;
  freeEntryPoint: number;
  delivered: number;
  cost: number;
};

type ZonedParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

function zonedParts(date: Date, timeZone: string): ZonedParts {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const read = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value ?? "0");
  return {
    year: read("year"),
    month: read("month"),
    day: read("day"),
    hour: read("hour"),
    minute: read("minute"),
    second: read("second"),
  };
}

/** Instant UTC that matches a local civil time in `timeZone`. */
export function zonedLocalToUtcMs(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  timeZone: string
): number {
  const wanted = Date.UTC(year, month - 1, day, hour, minute, second);
  let utc = wanted;
  for (let i = 0; i < 4; i += 1) {
    const parts = zonedParts(new Date(utc), timeZone);
    const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
    utc += wanted - asUtc;
  }
  return utc;
}

export function currentQuotaWindow(now: Date, timeZone: string): {
  year: number;
  month: number;
  startUnix: number;
  endUnix: number;
  resetAtUnix: number;
} {
  const parts = zonedParts(now, timeZone);
  const startMs = zonedLocalToUtcMs(parts.year, parts.month, 1, 0, 0, 0, timeZone);
  const nextMonth = parts.month === 12 ? 1 : parts.month + 1;
  const nextYear = parts.month === 12 ? parts.year + 1 : parts.year;
  const resetMs = zonedLocalToUtcMs(nextYear, nextMonth, 1, 0, 0, 0, timeZone);
  return {
    year: parts.year,
    month: parts.month,
    startUnix: Math.floor(startMs / 1000),
    endUnix: Math.floor(now.getTime() / 1000),
    resetAtUnix: Math.floor(resetMs / 1000),
  };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value != null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

export function pricingAnalyticsPoints(payload: unknown): PricingAnalyticsPoint[] {
  const root = asRecord(payload);
  const analytics = asRecord(root?.pricing_analytics) ?? root;
  const blocks = Array.isArray(analytics?.data) ? analytics.data : [];
  const points: PricingAnalyticsPoint[] = [];
  for (const block of blocks) {
    const row = asRecord(block);
    const dataPoints = Array.isArray(row?.data_points) ? row.data_points : [];
    for (const point of dataPoints) {
      const item = asRecord(point);
      if (!item) continue;
      points.push({
        start: typeof item.start === "number" ? item.start : undefined,
        end: typeof item.end === "number" ? item.end : undefined,
        volume: typeof item.volume === "number" ? item.volume : 0,
        cost: typeof item.cost === "number" ? item.cost : 0,
        pricing_type: typeof item.pricing_type === "string" ? item.pricing_type : undefined,
        pricing_category: typeof item.pricing_category === "string" ? item.pricing_category : undefined,
        phone_number: typeof item.phone_number === "string" ? item.phone_number : undefined,
        country: typeof item.country === "string" ? item.country : undefined,
      });
    }
  }
  return points;
}

function volumeOf(point: PricingAnalyticsPoint): number {
  return Number.isFinite(point.volume) ? Math.max(0, point.volume ?? 0) : 0;
}

function costOf(point: PricingAnalyticsPoint): number {
  return Number.isFinite(point.cost) ? point.cost ?? 0 : 0;
}

function upper(value: string | undefined): string {
  return (value ?? "").trim().toUpperCase();
}

export function summarizeFreeTierUsage(points: PricingAnalyticsPoint[]): FreeTierUsage {
  let freeUsed = 0;
  let paidService = 0;
  let paidOther = 0;
  let freeEntryPoint = 0;
  let delivered = 0;
  let cost = 0;

  for (const point of points) {
    const volume = volumeOf(point);
    delivered += volume;
    cost += costOf(point);
    const type = upper(point.pricing_type);
    const category = upper(point.pricing_category);
    if (type === "FREE_CUSTOMER_SERVICE") {
      freeUsed += volume;
    } else if (type === "FREE_ENTRY_POINT" || type === "FREE_TIER") {
      freeEntryPoint += volume;
    } else if (type === "REGULAR" && category === "SERVICE") {
      paidService += volume;
    } else if (type === "REGULAR") {
      paidOther += volume;
    }
  }

  const freeRemaining = Math.max(0, FREE_SERVICE_MESSAGES_PER_MONTH - freeUsed);
  return {
    freeLimit: FREE_SERVICE_MESSAGES_PER_MONTH,
    freeUsed,
    freeRemaining,
    paidService,
    paidOther,
    freeEntryPoint,
    delivered,
    cost: Math.round(cost * 10000) / 10000,
  };
}

export function digitsPhone(value: string | null | undefined): string {
  return (value ?? "").replace(/\D/g, "");
}
