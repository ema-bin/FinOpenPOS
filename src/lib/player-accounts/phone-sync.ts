import { createServiceClient } from "@/lib/supabase/service";
import { normalizePhone } from "./phones";

/** Actualiza solo el campo normalizado. No toca el teléfono original. */
export async function syncPlayerPhoneNorm(playerId: number, phone: string | null | undefined) {
  try {
    const normalized = normalizePhone(phone);
    const service = createServiceClient();
    await service
      .from("players")
      .update({
        phone_e164: normalized.e164,
        phone_norm_status: normalized.status,
      })
      .eq("id", playerId);
  } catch {
    // Si todavía no está la migración, el alta de Players sigue funcionando.
  }
}
