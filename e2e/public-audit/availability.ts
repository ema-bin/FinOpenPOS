import type { APIRequestContext } from "@playwright/test";
import { addDaysIso, todayInAuditZone } from "./dates";
import { auditBaseUrl, auditClubSlug } from "./env";

export type SummaryDay = {
  date: string;
  availableSlots: number;
  status: string;
  level: string;
};

export type AvailabilityMap = {
  today: string;
  days: SummaryDay[];
  many?: SummaryDay;
  few?: SummaryDay;
  none?: SummaryDay;
  pending?: SummaryDay;
  available?: SummaryDay;
};

export async function loadAvailabilityMap(request: APIRequestContext): Promise<AvailabilityMap> {
  const today = todayInAuditZone();
  const hasta = addDaysIso(today, 13);
  const url = `${auditBaseUrl()}/api/public/clubs/${auditClubSlug()}/availability-summary?desde=${today}&hasta=${hasta}`;
  const response = await request.get(url);
  if (!response.ok()) {
    return { today, days: [] };
  }
  const body = (await response.json()) as { days?: SummaryDay[] };
  const days = body.days ?? [];
  return {
    today,
    days,
    available: days.find((day) => day.status === "AVAILABLE" && day.availableSlots > 0),
    many: days.find((day) => day.availableSlots >= 6),
    few: days.find((day) => day.availableSlots > 0 && day.availableSlots <= 2),
    none: days.find((day) => day.status === "FULLY_BOOKED" || day.status === "NO_ELIGIBLE_SLOTS" || (day.status === "AVAILABLE" && day.availableSlots === 0)),
    pending: days.find((day) => day.status === "SCHEDULE_NOT_GENERATED"),
  };
}
