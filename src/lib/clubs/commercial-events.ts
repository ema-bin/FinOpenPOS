import type { SupabaseClient } from "@supabase/supabase-js";
import { publicFailureMessage } from "@/lib/api-error";

export const COMMERCIAL_EVENTS_SCRIPT = "scripts/add-commercial-events.sql";

export const COMMERCIAL_EVENT_TYPES = [
  "trial_activated",
  "plan_viewed",
  "limit_reached",
  "expansion_requested",
  "full_access_requested",
  "request_approved",
  "converted_off_trial",
] as const;

export type CommercialEventType = (typeof COMMERCIAL_EVENT_TYPES)[number];

export class CommercialEventError extends Error {
  readonly missing: boolean;

  constructor(message: string, readonly status: number, missing = false) {
    super(message);
    this.name = "CommercialEventError";
    this.missing = missing;
  }
}

type DbError = { code?: string; message?: string } | null;

export function missingCommercialEvents(error: DbError): boolean {
  if (!error) return false;
  if (error.code !== "42P01" && error.code !== "PGRST205" && !/schema cache|does not exist|relation/i.test(error.message ?? "")) {
    return false;
  }
  return /commercial_events/i.test(error.message ?? "") || error.code === "42P01" || error.code === "PGRST205";
}

/** Inserta un evento. No lo actualiza ni lo borra. */
export async function recordCommercialEvent(
  service: SupabaseClient,
  input: {
    type: CommercialEventType;
    clubId: number;
    actorId?: string | null;
    payload?: Record<string, unknown>;
  },
): Promise<void> {
  const written = await service
    .from("commercial_events")
    .insert({
      event_type: input.type,
      club_id: input.clubId,
      actor_id: input.actorId ?? null,
      payload: input.payload ?? {},
    })
    .select("id")
    .maybeSingle();
  if (missingCommercialEvents(written.error)) {
    throw new CommercialEventError(`Falta aplicar ${COMMERCIAL_EVENTS_SCRIPT} en la base.`, 503, true);
  }
  if (written.error) {
    console.error("commercial event:", written.error);
    throw new CommercialEventError(publicFailureMessage(written.error), 500);
  }
  if (!written.data) throw new CommercialEventError("No se pudo guardar el evento comercial", 500);
}
