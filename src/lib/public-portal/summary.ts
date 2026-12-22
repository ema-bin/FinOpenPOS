import type { ClubAvailabilityStatus } from "@/lib/club-availability";

export const LOW_AVAILABILITY_MAX = 2;
export const AVAILABILITY_SUMMARY_MAX_DAYS = 14;

export type DayAvailabilityLevel = "available" | "low" | "full" | "pending" | "closed" | "none";

export type PublicAvailabilityDaySummary = {
  date: string;
  availableSlots: number;
  status: ClubAvailabilityStatus;
  level: DayAvailabilityLevel;
};

export function dayAvailabilityLevel(status: ClubAvailabilityStatus, availableSlots: number): DayAvailabilityLevel {
  if (status === "CLOSED") return "closed";
  if (status === "SCHEDULE_NOT_GENERATED") return "pending";
  if (status === "ERROR") return "none";
  if (availableSlots <= 0 || status === "FULLY_BOOKED" || status === "NO_ELIGIBLE_SLOTS") return "full";
  if (availableSlots <= LOW_AVAILABILITY_MAX) return "low";
  return "available";
}

export function dayAvailabilityLabel(level: DayAvailabilityLevel, availableSlots: number): string {
  if (level === "available") return `${availableSlots} turnos disponibles`;
  if (level === "low") return `Quedan ${availableSlots} ${availableSlots === 1 ? "turno" : "turnos"}`;
  if (level === "full") return "Sin turnos disponibles";
  if (level === "pending") return "Agenda todavía no habilitada";
  if (level === "closed") return "Complejo cerrado";
  return "Sin datos de disponibilidad";
}

export function dayAvailabilityShortLabel(level: DayAvailabilityLevel, availableSlots: number): string {
  if (level === "available" || level === "low") {
    return `${availableSlots} ${availableSlots === 1 ? "libre" : "libres"}`;
  }
  if (level === "full") return "Completo";
  if (level === "pending") return "Sin agenda";
  if (level === "closed") return "Cerrado";
  return "";
}
