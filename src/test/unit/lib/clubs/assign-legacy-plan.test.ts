import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { assignClubPlan, assignLegacyPlan, ClubAltaError, parsePlatformPlanCode } from "@/lib/clubs/create-club";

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

function lookupClient(options: {
  onEq: (column: string, value: unknown) => void;
  plan: { data: { id: number } | null; error: { code?: string; message: string } | null };
  onInsert?: (payload: unknown) => void;
}): SupabaseClient {
  return {
    from(table: string) {
      if (table === "plans") {
        return {
          select() {
            return this;
          },
          eq(column: string, value: unknown) {
            options.onEq(column, value);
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
          return Promise.resolve({ error: null });
        },
      };
    },
  } as unknown as SupabaseClient;
}

describe("plan según el origen del alta", () => {
  it("el registro autogestionado toma el Trial vigente", async () => {
    let lookup: unknown;
    let payload: unknown;
    await assignClubPlan(
      lookupClient({
        plan: { data: { id: 2 }, error: null },
        onEq: (column, value) => {
          lookup = [column, value];
        },
        onInsert: (value) => {
          payload = value;
        },
      }),
      15,
      "admin-1",
      { source: "signup" }
    );
    expect(lookup).toEqual(["is_current_trial", true]);
    expect(payload).toMatchObject({ club_id: 15, plan_id: 2, assigned_by: "admin-1" });
  });

  it("la plataforma usa el código que eligió", async () => {
    let lookup: unknown;
    await assignClubPlan(
      lookupClient({
        plan: { data: { id: 4 }, error: null },
        onEq: (column, value) => {
          lookup = [column, value];
        },
      }),
      15,
      "actor-1",
      { source: "platform", code: "trial" }
    );
    expect(lookup).toEqual(["code", "trial"]);
  });

  it("un código desconocido no asigna un plan", async () => {
    await expect(
      assignClubPlan(
        lookupClient({
          plan: { data: null, error: null },
          onEq: () => undefined,
        }),
        15,
        "actor-1",
        { source: "platform", code: "inexistente" }
      )
    ).rejects.toMatchObject({ status: 400, message: "Ese plan no existe." });
  });

  it("acepta un código de plan vacío como Legacy y rechaza otra cosa", () => {
    expect(parsePlatformPlanCode(undefined)).toEqual({ ok: true, code: null });
    expect(parsePlatformPlanCode(" Trial ")).toEqual({ ok: true, code: "trial" });
    expect(parsePlatformPlanCode({ code: "trial" })).toEqual({ ok: false, error: "El plan no es válido" });
  });
});
