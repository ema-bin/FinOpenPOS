import { takeMemoryRateLimit, takeSharedRateLimit } from "@/lib/rate-limit/shared";

/** Límite simple en memoria por IP. Suficiente para tests y respaldo local. */
export function allowPublicRequest(key: string, limit = 60, windowMs = 60_000): boolean {
  return takeMemoryRateLimit(key, limit, windowMs);
}

export async function allowPublicRequestShared(
  key: string,
  limit = 60,
  windowMs = 60_000
): Promise<boolean> {
  return takeSharedRateLimit(key, limit, windowMs);
}

export function publicClientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip") || "unknown";
}
