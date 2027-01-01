import { takeSharedRateLimit } from "@/lib/rate-limit/shared";

export async function takeRateLimit(key: string, limit: number, windowMs: number): Promise<boolean> {
  return takeSharedRateLimit(key, limit, windowMs);
}

export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}
