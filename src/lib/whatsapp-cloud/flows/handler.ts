import type { SupabaseClient } from "@supabase/supabase-js";
import { isIsoDate } from "@/lib/class-time";
import {
  getClubAvailability,
  loadClubAvailabilityClub,
  type ClubAvailabilityClub,
  type ClubAvailabilityResult,
} from "@/lib/club-availability";
import { clubLocalClock } from "@/lib/free-slots-message";
import { whatsappAppSecret } from "@/lib/whatsapp-cloud/config";
import { whatsappFlowsPocClubId, whatsappFlowsPocEnabled } from "@/lib/whatsapp-cloud/flows/config";
import { recordFlowMetric } from "@/lib/whatsapp-cloud/flows/metrics";
import {
  FLOW_SCREEN_RESULTS,
  FLOW_SCREEN_SELECT_DATE,
  resultsScreen,
  selectDateScreen,
  type FlowScreenResponse,
} from "@/lib/whatsapp-cloud/flows/screens";
import {
  findFlowSessionByToken,
  sessionIsOpen,
  updateFlowSession,
  type FlowSession,
} from "@/lib/whatsapp-cloud/flows/sessions";
import { verifyFlowTokenSignature } from "@/lib/whatsapp-cloud/flows/token-signature";

export type FlowHandlerDeps = {
  now?: () => Date;
  clubId?: number | null;
  enabled?: boolean;
  loadClub?: (clubId: number) => Promise<ClubAvailabilityClub | null>;
  availability?: (input: { clubId: number; date: string; now: Date }) => Promise<ClubAvailabilityResult>;
  findSession?: (token: string) => Promise<FlowSession | null>;
  saveSession?: (
    sessionId: string,
    patch: { status?: FlowSession["status"]; lastDate?: string | null; completedAt?: string | null }
  ) => Promise<void>;
  metric?: typeof recordFlowMetric;
};

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function flag(value: unknown): boolean {
  return value === true || value === "true";
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

async function clubOf(
  supabase: SupabaseClient,
  session: FlowSession,
  deps: FlowHandlerDeps
): Promise<ClubAvailabilityClub | null> {
  const configured = deps.clubId === undefined ? whatsappFlowsPocClubId() : deps.clubId;
  if (!configured || configured !== session.clubId) return null;
  if (deps.loadClub) return deps.loadClub(session.clubId);
  return loadClubAvailabilityClub(supabase, session.clubId);
}

export async function handleFlowAction(
  supabase: SupabaseClient,
  payload: Record<string, unknown>,
  deps: FlowHandlerDeps = {}
): Promise<{ response: Record<string, unknown>; httpStatus: number }> {
  const started = Date.now();
  const action = text(payload.action) ?? "";
  const now = deps.now ?? (() => new Date());
  const metric = deps.metric ?? recordFlowMetric;

  if (action === "ping") {
    return { response: { data: { status: "active" } }, httpStatus: 200 };
  }

  const data = asRecord(payload.data);
  if (data.error || data.error_message) {
    await metric(supabase, {
      kind: "error",
      eventName: "client_error_notification",
      detail: { error: text(data.error), action },
    });
    return { response: { data: { acknowledged: true } }, httpStatus: 200 };
  }

  const flowToken = text(payload.flow_token);
  if (!flowToken) {
    return { response: { data: { acknowledged: true } }, httpStatus: 200 };
  }

  const signature = text(payload.flow_token_signature);
  if (!verifyFlowTokenSignature(signature, flowToken, whatsappAppSecret())) {
    await metric(supabase, { kind: "error", eventName: "invalid_flow_token_signature" });
    return { response: { error: "Invalid flow token signature" }, httpStatus: 403 };
  }

  const enabled = deps.enabled ?? whatsappFlowsPocEnabled();
  const session = deps.findSession
    ? await deps.findSession(flowToken)
    : await findFlowSessionByToken(supabase, flowToken);

  const failSelect = async (club: ClubAvailabilityClub | null, message: string): Promise<FlowScreenResponse> => {
    if (club) return selectDateScreen(club, now(), message);
    const today = clubLocalClock(now(), "America/Argentina/Buenos_Aires").date;
    return {
      screen: FLOW_SCREEN_SELECT_DATE,
      data: {
        club_name: "Padel Center Puan",
        description: "Consultá los horarios disponibles para jugar.",
        min_date: today,
        max_date: today,
        error_message: message.slice(0, 80),
      },
    };
  };

  if (!session) {
    const screen = await failSelect(null, "La consulta no es válida. Escribí FLOW de nuevo.");
    return { response: screen, httpStatus: 200 };
  }

  if (!enabled || !sessionIsOpen(session, now())) {
    if (session.status === "open") {
      await (deps.saveSession ?? ((id, patch) => updateFlowSession(supabase, id, patch)))(session.id, {
        status: "expired",
      });
    }
    const club = await clubOf(supabase, session, deps);
    const screen = await failSelect(club, "La consulta expiró. Escribí FLOW de nuevo.");
    return { response: screen, httpStatus: 200 };
  }

  const club = await clubOf(supabase, session, deps);
  if (!club) {
    const screen = await failSelect(null, "No pudimos consultar la disponibilidad.");
    return { response: screen, httpStatus: 200 };
  }

  const screenName = text(payload.screen);
  await metric(supabase, {
    sessionId: session.id,
    correlationId: session.id,
    kind: action === "INIT" || action === "BACK" ? "navigation" : "data_exchange",
    eventName: action || "unknown",
    detail: { screen: screenName },
  });

  if (action === "INIT" || action === "BACK") {
    return { response: selectDateScreen(club, now()), httpStatus: 200 };
  }

  if (action !== "data_exchange") {
    await metric(supabase, {
      sessionId: session.id,
      kind: "error",
      eventName: "unknown_action",
      detail: { action },
    });
    return { response: selectDateScreen(club, now(), "No pudimos continuar. Volvé a elegir la fecha."), httpStatus: 200 };
  }

  if (screenName && screenName !== FLOW_SCREEN_SELECT_DATE && screenName !== FLOW_SCREEN_RESULTS) {
    await metric(supabase, {
      sessionId: session.id,
      kind: "error",
      eventName: "unknown_screen",
      detail: { screen: screenName },
    });
    return { response: selectDateScreen(club, now(), "Pantalla no reconocida."), httpStatus: 200 };
  }

  const retry = flag(data.retry);
  const more = flag(data.more);
  const finishing = screenName === FLOW_SCREEN_RESULTS && !retry && !more;
  if (finishing) {
    return {
      response: {
        screen: "SUCCESS",
        data: {
          extension_message_response: {
            params: { flow_token: flowToken, completed: true },
          },
        },
      },
      httpStatus: 200,
    };
  }

  const requestedDate = text(data.date) ?? (retry || more ? session.lastDate : null);

  if (!requestedDate || !isIsoDate(requestedDate)) {
    return {
      response: selectDateScreen(club, now(), "Elegí una fecha válida."),
      httpStatus: 200,
    };
  }

  const dbStarted = Date.now();
  const availability = deps.availability
    ? await deps.availability({ clubId: session.clubId, date: requestedDate, now: now() })
    : await getClubAvailability(supabase, { clubId: session.clubId, date: requestedDate, now: now() });
  const dbMs = Date.now() - dbStarted;

  const page = more ? Number(data.page ?? 0) + 1 : 0;
  const built = resultsScreen({ result: availability, page });
  await (deps.saveSession ?? ((id, patch) => updateFlowSession(supabase, id, patch)))(session.id, {
    lastDate: requestedDate,
  });
  await metric(supabase, {
    sessionId: session.id,
    correlationId: session.id,
    kind: "availability",
    eventName: availability.status,
    dateQueried: requestedDate,
    slotsReturned: availability.slots.length,
    durationMs: {
      database: dbMs,
      total: Date.now() - started,
    },
    detail: { page: built.page, pages: built.pages },
  });

  return {
    response: { screen: built.screen, data: built.data },
    httpStatus: 200,
  };
}
