import { describe, expect, it } from "vitest";
import {
  additionBlock,
  moduleBlock,
  modulesTurningOn,
  readOnlyBlock,
  type PlanModuleKey,
} from "@/lib/clubs/plan-limits";
import type { EffectivePlan } from "@/lib/clubs/effective-plan";

const trial: EffectivePlan = {
  assigned: true,
  clubId: 1,
  plan: { id: 2, code: "trial", name: "Trial", kind: "trial", expiryBehavior: "none" },
  status: "active",
  startsAt: "2026-12-01T00:00:00.000Z",
  endsAt: null,
  daysRemaining: null,
  capabilities: [
    { key: "courts", kind: "limit", label: "Canchas", enabled: true, limit: 4, source: "plan" },
    { key: "users", kind: "limit", label: "Usuarios", enabled: true, limit: null, source: "plan" },
    { key: "module_buffet", kind: "module", label: "Cantina", enabled: false, limit: null, source: "plan" },
    { key: "module_classes", kind: "module", label: "Clases", enabled: true, limit: null, source: "plan" },
  ],
};

describe("tope de un recurso", () => {
  it("deja crear cuando todavía hay lugar y cuando el tope es nulo", () => {
    expect(additionBlock(trial, "courts", 3, 1)).toBeNull();
    expect(additionBlock(trial, "users", 40, 1)).toBeNull();
    expect(additionBlock(trial, "courts", 4, 0)).toBeNull();
  });

  it("nombra el plan, el uso y el límite cuando la creación lo pasaría", () => {
    expect(additionBlock(trial, "courts", 4, 1)).toBe(
      "Tu plan Trial permite configurar hasta 4 canchas. Hoy hay 4. Si necesitás administrar más canchas, podés solicitar una ampliación de tu acceso.",
    );
  });

  it("un complejo sin plan no queda sin tope", () => {
    expect(additionBlock({ assigned: false, clubId: 1 }, "courts", 0, 1)).toBe(
      "Este complejo no tiene un plan asignado.",
    );
  });

  it("una capacidad apagada no se puede ampliar", () => {
    const closed = {
      ...trial,
      capabilities: trial.capabilities.map((item) =>
        item.key === "courts" ? { ...item, enabled: false } : item,
      ),
    };
    expect(additionBlock(closed, "courts", 0, 1)).toMatch(/no incluye Canchas/);
  });
});

describe("módulos del plan", () => {
  it("solo mira los que pasan de apagado a encendido", () => {
    const previous: Partial<Record<PlanModuleKey, boolean>> = { module_buffet: true, module_classes: false };
    const next: Partial<Record<PlanModuleKey, boolean>> = { module_buffet: true, module_classes: true, module_packs: false };
    expect(modulesTurningOn(previous, next)).toEqual(["module_classes"]);
  });

  it("deja encender un módulo habilitado y frena uno que el plan no incluye", () => {
    expect(moduleBlock(trial, "module_classes")).toBeNull();
    expect(moduleBlock(trial, "module_buffet")).toBe(
      "Tu plan Trial no incluye Cantina. Si lo necesitás, podés solicitar una ampliación de tu acceso.",
    );
  });
});

describe("solo lectura", () => {
  it("frena el alta y no frena un plan que no corta", () => {
    expect(readOnlyBlock({ ...trial, status: "read_only" })).toBe(
      "El acceso de Trial está en solo lectura. Podés consultar y cerrar lo que ya estaba abierto.",
    );
    expect(readOnlyBlock(trial)).toBeNull();
    expect(readOnlyBlock({ assigned: false, clubId: 1 })).toBeNull();
  });
});
