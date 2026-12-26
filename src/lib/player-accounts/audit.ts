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
