import { addDaysIso } from "@/lib/class-time";
import type { ClubAvailabilityClub, ClubAvailabilityResult } from "@/lib/club-availability";
import { clubLocalClock, freeSlotsStart } from "@/lib/free-slots-message";
import { formatLongDate } from "@/lib/whatsapp-cloud/conversation/dates";
import { whatsappFlowsPocMaxDays } from "@/lib/whatsapp-cloud/flows/config";

export const FLOW_SCREEN_SELECT_DATE = "SELECT_DATE";
export const FLOW_SCREEN_RESULTS = "RESULTS";

const BODY_LIMIT = 4000;

export type FlowScreenResponse = {
  screen: string;
  data: Record<string, unknown>;
};

function clubDay(club: ClubAvailabilityClub, now: Date): string {
  const clock = clubLocalClock(now, club.timeZone);
  return freeSlotsStart({
    date: clock.date,
    hour: clock.hour,
    minute: clock.minute,
    openTime: club.openTime,
    closeTime: club.closeTime,
    overnight: club.overnight,
  }).date;
}

export function selectDateScreen(
  club: ClubAvailabilityClub,
  now: Date,
  errorMessage?: string
): FlowScreenResponse {
  const minDate = clubDay(club, now);
  const data: Record<string, unknown> = {
    club_name: club.clubName.slice(0, 80),
    description: "Consultá los horarios disponibles para jugar.",
    min_date: minDate,
    max_date: addDaysIso(minDate, whatsappFlowsPocMaxDays()),
  };
  if (errorMessage) data.error_message = errorMessage.slice(0, 80);
  return { screen: FLOW_SCREEN_SELECT_DATE, data };
}

function slotLines(result: ClubAvailabilityResult): string {
  return result.slots
    .map((slot) => `${slot.startTime} a ${slot.endTime}\n${slot.courtName}`)
    .join("\n\n");
}

function paginate(text: string, page: number): { text: string; page: number; pages: number } {
  if (text.length <= BODY_LIMIT) return { text: text || " ", page: 0, pages: 1 };
  const chunks: string[] = [];
  let rest = text;
  while (rest.length > 0) {
    if (rest.length <= BODY_LIMIT) {
      chunks.push(rest);
      break;
    }
    const cut = rest.lastIndexOf("\n\n", BODY_LIMIT);
    const size = cut > 0 ? cut : BODY_LIMIT;
    chunks.push(rest.slice(0, size));
    rest = rest.slice(size).replace(/^\n+/, "");
  }
  const safePage = Math.min(Math.max(0, page), chunks.length - 1);
  const suffix = chunks.length > 1 ? `\n\nPágina ${safePage + 1} de ${chunks.length}.` : "";
  return { text: `${chunks[safePage]}${suffix}`, page: safePage, pages: chunks.length };
}

export function resultsScreen(input: {
  result: ClubAvailabilityResult;
  page?: number;
}): FlowScreenResponse & { page: number; pages: number } {
  const dateLabel = formatLongDate(input.result.date);
  const contact = input.result.contact?.trim() || "";
  let summary = "";
  let body = "";
  let footer = "Finalizar";
  let retry = false;

  if (input.result.status === "AVAILABLE") {
    const count = input.result.slots.length;
    summary = count === 1 ? "Encontramos 1 turno disponible." : `Encontramos ${count} turnos disponibles.`;
    body = slotLines(input.result);
  } else if (input.result.status === "FULLY_BOOKED" || input.result.status === "NO_ELIGIBLE_SLOTS") {
    summary = "Sin turnos disponibles.";
    body = "Por el momento no tenemos turnos disponibles para esta fecha.";
  } else if (input.result.status === "SCHEDULE_NOT_GENERATED") {
    summary = "Agenda no habilitada.";
    body = "Todavía no tenemos habilitada la agenda para esta fecha.\n\nSi querés reservar con mayor anticipación, comunicate directamente con el complejo.";
  } else if (input.result.status === "CLOSED") {
    summary = "Complejo cerrado.";
    body = "El complejo permanecerá cerrado durante esta fecha.";
  } else {
    summary = "Error de consulta.";
    body = "No pudimos consultar la disponibilidad en este momento.\n\nPor favor, volvé a intentarlo.";
    footer = "Reintentar";
    retry = true;
  }

  const paged = paginate(body, input.page ?? 0);
  if (!retry && paged.pages > 1 && paged.page < paged.pages - 1) footer = "Ver más horarios";

  return {
    screen: FLOW_SCREEN_RESULTS,
    page: paged.page,
    pages: paged.pages,
    data: {
      club_name: (input.result.clubName || "Padel Center Puan").slice(0, 80),
      date_label: dateLabel.slice(0, 80),
      summary: (input.result.status === "AVAILABLE" ? summary : dateLabel).slice(0, 4096),
      slots_text: paged.text,
      contact_text: contact ? `Contacto del complejo: ${contact}`.slice(0, 409) : "Sin contacto publicado.",
      show_contact: Boolean(contact) && input.result.status === "SCHEDULE_NOT_GENERATED",
      footer_label: footer,
      retry,
      more: !retry && paged.pages > 1 && paged.page < paged.pages - 1,
      page: paged.page,
      last_date: input.result.date,
      hint: "Para consultar otra fecha, tocá atrás.",
    },
  };
}
