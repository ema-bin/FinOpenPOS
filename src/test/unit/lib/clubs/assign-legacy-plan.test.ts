import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { assignLegacyPlan, ClubAltaError } from "@/lib/clubs/create-club";

function client(options: {
  plan: { data: { id: number } | null; error: { code?: string; message: string } | null };
  insertError?: { code?: string; message: string } | null;
  onInsert?: (payload: unknown) => void;
}): SupabaseClient {
  return {
    from(table: string) {
      if (table === "plans") {
        return {
          select() {
            return this;
          },
          eq() {
            return this;
          },
          maybeSingle() {
            return Promise.resolve(options.plan);
          },
        };
      }
      return {
        insert(payload: unknown) {
          options.onInsert?.(payload);
          return Promise.resolve({ error: options.insertError ?? null });
        },
      };
    },
  } as unknown as SupabaseClient;
}

describe("asignación Legacy al crear un complejo", () => {
  it("guarda el plan Legacy para ese complejo y quien lo dio de alta", async () => {
    let payload: unknown;
    await assignLegacyPlan(
      client({
        plan: { data: { id: 7 }, error: null },
        onInsert: (value) => {
          payload = value;
        },
      }),
      15,
      "actor-1"
    );
    expect(payload).toEqual({
      club_id: 15,
      plan_id: 7,
      status: "active",
      assigned_by: "actor-1",
    });
  });

  it("avisa si falta correr el script", async () => {
    const error = await assignLegacyPlan(
      client({ plan: { data: null, error: { code: "PGRST205", message: "plans" } } }),
      15,
      "actor-1"
    ).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ClubAltaError);
    expect(error).toMatchObject({
      status: 503,
      message: "Falta aplicar scripts/add-commercial-plans.sql en la base.",
    });
  });

  it("avisa si el script no dejó el plan Legacy", async () => {
    await expect(
      assignLegacyPlan(client({ plan: { data: null, error: null } }), 15, "actor-1")
    ).rejects.toMatchObject({ status: 503 });
  });
});
