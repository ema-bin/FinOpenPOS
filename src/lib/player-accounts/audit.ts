import { createServiceClient } from "@/lib/supabase/service";

export async function recordPlayerAccountAudit(input: {
  actorId?: string | null;
  clubId?: number | null;
  userId?: string | null;
  playerId?: number | null;
  action: string;
  detail?: Record<string, unknown>;
}) {
  try {
    const service = createServiceClient();
    await service.from("player_account_audit").insert({
      actor_id: input.actorId ?? null,
      club_id: input.clubId ?? null,
      user_id: input.userId ?? null,
      player_id: input.playerId ?? null,
      action: input.action,
      detail: input.detail ?? null,
    });
  } catch {
    // La auditoría no debe cortar el flujo principal.
  }
}

export async function recordPlayerBookingAudit(input: {
  userId?: string | null;
  clubId: number;
  playerId: number;
  action: "booking_reserved" | "booking_cancelled";
  slotId: number;
  date: string;
  startTime: string;
  endTime: string;
  courtId?: number | null;
  courtName?: string | null;
  channel: string;
  duplicate?: boolean;
}) {
  if (input.duplicate) return;
  if (!input.date || !input.startTime) return;
  await recordPlayerAccountAudit({
    actorId: input.userId ?? null,
    clubId: input.clubId,
    userId: input.userId ?? null,
    playerId: input.playerId,
    action: input.action,
    detail: {
      slotId: input.slotId,
      date: input.date.slice(0, 10),
      startTime: input.startTime.slice(0, 5),
      endTime: input.endTime.slice(0, 5),
      courtId: input.courtId ?? null,
      courtName: input.courtName ?? null,
      channel: input.channel,
    },
  });
}
