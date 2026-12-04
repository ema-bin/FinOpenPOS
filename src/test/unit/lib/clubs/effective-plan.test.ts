import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  capabilityOf,
  isTrialAccess,
  loadEffectivePlan,
  PlanAccessError,
  resolveEffectivePlan,
  planExpiryNotice,
  trialIndicatorLabel,
  type CapabilitySnapshot,
  type PlanSnapshot,
} from "@/lib/clubs/effective-plan";

const NOW = new Date("2026-12-01T15:00:00.000Z");

const legacy: PlanSnapshot = {
  id: 1,
  code: "legacy",
  name: "Legacy",
  kind: "legacy",
  expiryBehavior: "none",
};

const trial: PlanSnapshot = {
  id: 2,
  code: "trial",
  name: "Trial",
  kind: "trial",
  expiryBehavior: "none",
};

const catalog: CapabilitySnapshot[] = [
  { key: "module_buffet", kind: "module", label: "Cantina", enabled: true, limit: null },
  { key: "courts", kind: "limit", label: "Canchas", enabled: true, limit: 4 },
  { key: "users", kind: "limit", label: "Usuarios", enabled: true, limit: null },
];

function resolve(partial: Partial<Parameters<typeof resolveEffectivePlan>[0]> = {}) {
  return resolveEffectivePlan({
    clubId: 3,
    assignment: { startsAt: "2026-01-01T00:00:00.000Z", endsAt: null, status: "active" },
    plan: legacy,
    catalog: catalog.map(({ key, kind, label }) => ({ key, kind, label })),
    capabilities: catalog.map(({ key, enabled, limit }) => ({ key, enabled, limit })),
    overrides: [],
    now: NOW,
    ...partial,
  });
}

describe("capacidad efectiva", () => {
  it("un complejo sin asignación no queda con acceso ilimitado", () => {
    const plan = resolve({ assignment: null, plan: null });
    expect(plan).toEqual({ assigned: false, clubId: 3 });
    expect(isTrialAccess(plan)).toBe(false);
    expect(trialIndicatorLabel(plan)).toBeNull();
    expect(capabilityOf(plan, "courts")).toBeNull();
  });

  it("Legacy no es Trial y no tiene cuenta regresiva", () => {
    const plan = resolve();
    expect(isTrialAccess(plan)).toBe(false);
    expect(trialIndicatorLabel(plan)).toBeNull();
    expect(plan).toMatchObject({ daysRemaining: null, endsAt: null, status: "active" });
    expect(capabilityOf(plan, "courts")).toMatchObject({ limit: 4, source: "plan", label: "Canchas" });
    expect(capabilityOf(plan, "users")).toMatchObject({ limit: null, source: "plan" });
  });

  it("ordena las capacidades como el catálogo", () => {
    const plan = resolve();
    expect(plan.assigned && plan.capabilities.map((item) => item.key)).toEqual([
      "courts",
      "users",
      "module_buffet",
    ]);
  });

  it("el Trial con vencimiento informa los días que faltan", () => {
    const plan = resolve({
      plan: trial,
      assignment: {
        startsAt: "2026-12-01T15:00:00.000Z",
        endsAt: "2026-12-26T15:00:00.000Z",
        status: "active",
      },
    });
    expect(isTrialAccess(plan)).toBe(true);
    expect(plan).toMatchObject({ daysRemaining: 25 });
    expect(trialIndicatorLabel(plan)).toBe("Trial · 25 días restantes");
  });

  it("el Trial sin vencimiento no arma una cuenta regresiva", () => {
    const plan = resolve({ plan: trial });
    expect(plan).toMatchObject({ daysRemaining: null });
    expect(trialIndicatorLabel(plan)).toBe("Trial · Acceso gratuito de lanzamiento");
  });

  it("una excepción vigente pisa el tope del plan", () => {
    const plan = resolve({
      plan: trial,
      overrides: [
        {
          key: "courts",
          enabled: true,
          limit: 8,
          startsAt: "2026-11-01T00:00:00.000Z",
          endsAt: null,
        },
      ],
    });
    expect(capabilityOf(plan, "courts")).toMatchObject({ limit: 8, enabled: true, source: "override" });
  });

  it("una excepción puede dejar el tope en cero o quitarlo", () => {
    const closed = resolve({
      overrides: [{ key: "courts", enabled: true, limit: 0, startsAt: "2026-11-01T00:00:00.000Z", endsAt: null }],
    });
    const open = resolve({
      overrides: [{ key: "courts", enabled: true, limit: null, startsAt: "2026-11-01T00:00:00.000Z", endsAt: null }],
    });
    expect(capabilityOf(closed, "courts")).toMatchObject({ limit: 0 });
    expect(capabilityOf(open, "courts")).toMatchObject({ limit: null });
  });

  it("una excepción puede habilitar una capacidad que el plan no trae", () => {
    const plan = resolve({
      capabilities: catalog
        .filter((item) => item.key !== "users")
        .map(({ key, enabled, limit }) => ({ key, enabled, limit })),
      overrides: [
        { key: "users", enabled: true, limit: 5, startsAt: "2026-11-01T00:00:00.000Z", endsAt: null },
      ],
    });
    expect(capabilityOf(plan, "users")).toMatchObject({ enabled: true, limit: 5, source: "override", label: "Usuarios" });
  });

  it("ignora una excepción vencida o que todavía no empieza", () => {
    const plan = resolve({
      overrides: [
        { key: "courts", enabled: false, limit: 1, startsAt: "2026-01-01T00:00:00.000Z", endsAt: "2026-06-01T00:00:00.000Z" },
        { key: "users", enabled: false, limit: 1, startsAt: "2026-12-20T00:00:00.000Z", endsAt: null },
      ],
    });
    expect(capabilityOf(plan, "courts")).toMatchObject({ enabled: true, limit: 4, source: "plan" });
    expect(capabilityOf(plan, "users")).toMatchObject({ enabled: true, source: "plan" });
  });

  it("no pasa a solo lectura solo porque la fecha ya venció", () => {
    const plan = resolve({
      plan: trial,
      assignment: {
        startsAt: "2026-01-01T00:00:00.000Z",
        endsAt: "2026-11-01T00:00:00.000Z",
        status: "active",
      },
    });
    expect(plan).toMatchObject({ status: "active", daysRemaining: 0 });
    expect(trialIndicatorLabel(plan)).toBe("Trial · acceso vencido");
    expect(planExpiryNotice(plan)).toBeNull();
  });

  it("pasa a solo lectura cuando el plan lo pide y la fecha ya pasó", () => {
    const locking = { ...trial, expiryBehavior: "read_only" as const };
    const plan = resolve({
      plan: locking,
      assignment: {
        startsAt: "2026-01-01T00:00:00.000Z",
        endsAt: "2026-11-01T00:00:00.000Z",
        status: "active",
      },
    });
    expect(plan).toMatchObject({ status: "read_only", daysRemaining: 0 });
    expect(planExpiryNotice(plan)).toBe(
      "El acceso está en solo lectura. Podés consultar y cerrar lo que ya estaba abierto.",
    );
  });

  it("avisa a los 7 días y no asusta si el plan no corta", () => {
    const locking = { ...trial, expiryBehavior: "read_only" as const };
    const soon = resolve({
      plan: locking,
      assignment: {
        startsAt: "2026-01-01T00:00:00.000Z",
        endsAt: "2026-12-08T15:00:00.000Z",
        status: "active",
      },
    });
    expect(soon).toMatchObject({ status: "active", daysRemaining: 7 });
    expect(planExpiryNotice(soon)).toBe("Tu acceso vence en 7 días.");

    const tomorrow = resolve({
      plan: locking,
      assignment: {
        startsAt: "2026-01-01T00:00:00.000Z",
        endsAt: "2026-12-02T15:00:00.000Z",
        status: "active",
      },
    });
    expect(planExpiryNotice(tomorrow)).toBe("Tu acceso vence mañana.");

    const later = resolve({
      plan: locking,
      assignment: {
        startsAt: "2026-01-01T00:00:00.000Z",
        endsAt: "2026-12-09T15:00:00.000Z",
        status: "active",
      },
    });
    expect(planExpiryNotice(later)).toBeNull();
    expect(planExpiryNotice(resolve({
      plan: locking,
      assignment: { startsAt: "2026-01-01T00:00:00.000Z", endsAt: null, status: "active" },
    }))).toBeNull();
  });
});

function chain(result: { data: unknown; error: { code?: string; message: string } | null }) {
  const query = {
    select() {
      return query;
    },
    eq() {
      return query;
    },
    maybeSingle() {
      return Promise.resolve(result);
    },
    then(onFulfilled: (value: typeof result) => unknown, onRejected?: (reason: unknown) => unknown) {
      return Promise.resolve(result).then(onFulfilled, onRejected);
    },
  };
  return query;
}

describe("lectura del plan efectivo", () => {
  it("arma el resultado con la asignación, el plan y la excepción vigente", async () => {
    const service = {
      from(table: string) {
        if (table === "club_plan_assignments") {
          return chain({
            data: { plan_id: 2, starts_at: "2026-12-01T15:00:00.000Z", ends_at: null, status: "active" },
            error: null,
          });
        }
        if (table === "plans") {
          return chain({
            data: { id: 2, code: "trial", name: "Trial", kind: "trial", expiry_behavior: "none" },
            error: null,
          });
        }
        if (table === "capability_keys") {
          return chain({ data: [{ key: "courts", kind: "limit", label: "Canchas" }], error: null });
        }
        if (table === "plan_capabilities") {
          return chain({ data: [{ capability_key: "courts", enabled: true, limit_value: 4 }], error: null });
        }
        return chain({
          data: [
            {
              capability_key: "courts",
              enabled: true,
              limit_value: 6,
              starts_at: "2026-12-01T00:00:00.000Z",
              ends_at: null,
            },
          ],
          error: null,
        });
      },
    } as unknown as SupabaseClient;

    const plan = await loadEffectivePlan(service, 9, NOW);
    expect(isTrialAccess(plan)).toBe(true);
    expect(capabilityOf(plan, "courts")).toMatchObject({ limit: 6, source: "override" });
    expect(trialIndicatorLabel(plan)).toBe("Trial · Acceso gratuito de lanzamiento");
  });

  it("avisa si falta el catálogo", async () => {
    const service = {
      from() {
        return chain({ data: null, error: { code: "PGRST205", message: "plans" } });
      },
    } as unknown as SupabaseClient;
    await expect(loadEffectivePlan(service, 9, NOW)).rejects.toBeInstanceOf(PlanAccessError);
    await expect(loadEffectivePlan(service, 9, NOW)).rejects.toMatchObject({ status: 503 });
  });
});
