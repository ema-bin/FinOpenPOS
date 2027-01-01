import { afterEach, describe, expect, it, vi } from "vitest";

const rpc = vi.hoisted(() => vi.fn());

vi.mock("@/lib/supabase/service", () => ({
  createServiceClient: () => ({ rpc }),
}));

import { takeMemoryRateLimit, takeSharedRateLimit } from "@/lib/rate-limit/shared";

describe("rate limit compartido", () => {
  afterEach(() => {
    rpc.mockReset();
  });

  it("usa el resultado de la base cuando responde", async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    await expect(takeSharedRateLimit("otp:1", 5, 60_000)).resolves.toBe(false);
    expect(rpc).toHaveBeenCalledWith("take_rate_limit", {
      p_key: "otp:1",
      p_limit: 5,
      p_window_ms: 60_000,
    });
  });

  it("cae al límite local si la base falla", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    rpc.mockResolvedValue({ data: null, error: { message: "missing" } });
    const key = `local-${Date.now()}`;
    await expect(takeSharedRateLimit(key, 1, 60_000)).resolves.toBe(true);
    await expect(takeSharedRateLimit(key, 1, 60_000)).resolves.toBe(false);
  });

  it("el respaldo en memoria respeta el tope", () => {
    const key = `mem-${Date.now()}`;
    expect(takeMemoryRateLimit(key, 2, 60_000)).toBe(true);
    expect(takeMemoryRateLimit(key, 2, 60_000)).toBe(true);
    expect(takeMemoryRateLimit(key, 2, 60_000)).toBe(false);
  });
});
