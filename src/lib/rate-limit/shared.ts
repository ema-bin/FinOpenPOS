import { createServiceClient } from "@/lib/supabase/service";

const buckets = new Map<string, { count: number; resetAt: number }>();

/** Límite en memoria de esta instancia. Sirve de respaldo si la base no responde. */
export function takeMemoryRateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const current = buckets.get(key);
  if (!current || current.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (current.count >= limit) return false;
  current.count += 1;
  return true;
}

/**
 * Comparte el conteo entre instancias vía `take_rate_limit`.
 * Si el script todavía no está aplicado, o la base falla, cae al límite local.
 */
export async function takeSharedRateLimit(
  key: string,
  limit: number,
  windowMs: number
): Promise<boolean> {
  try {
    const service = createServiceClient();
    const { data, error } = await service.rpc("take_rate_limit", {
      p_key: key,
      p_limit: limit,
      p_window_ms: windowMs,
    });
    if (error) throw error;
    if (typeof data !== "boolean") throw new Error("take_rate_limit");
    return data;
  } catch (error) {
    console.error("Rate limit compartido no disponible; se usa el límite local.", error);
    return takeMemoryRateLimit(key, limit, windowMs);
  }
}
