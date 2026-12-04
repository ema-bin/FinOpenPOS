import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  changeClubPlan,
  extendClubPlan,
  parsePlanAssignment,
  parseRequestReview,
  PlatformPlanError,
  reviewAccessRequest,
  setCapabilityOverride,
} from "@/lib/clubs/platform-plan";

type Result = { data: unknown; error: { code?: string; message: string } | null };

function scripted(results: Record<string, Result[]>) {
  const writes: Array<{ table: string; op: string; payload: unknown }> = [];
  const client = {
    from(table: string) {
      let op = "select";
      let payload: unknown;
      const builder = {
        select() { return builder; },
        insert(value: unknown) { op = "insert"; payload = value; return builder; },
        update(value: unknown) { op = "update"; payload = value; return builder; },
        upsert(value: unknown) { op = "upsert"; payload = value; return builder; },
        delete() { op = "delete"; return builder; },
        eq() { return builder; },
        neq() { return builder; },
        order() { return builder; },
        limit() { return builder; },
        maybeSingle() {
          if (op !== "select") writes.push({ table, op, payload });
          const next = results[table]?.shift() ?? { data: null, error: null };
          return Promise.resolve(next);
        },
      };
      return builder;
    },
  };
  return { client: client as unknown as SupabaseClient, writes };
}

describe("bandeja de plataforma", () => {
  it("aprobar guarda el estado y la auditoría, y no toca el plan", async () => {
    const { client, writes } = scripted({
      access_requests: [
        { data: { id: 4, club_id: 1, status: "pending", admin_notes: null }, error: null },
        { data: { id: 4 }, error: null },
      ],
      platform_audit: [{ data: { id: 9 }, error: null }],
      commercial_events: [{ data: { id: 1 }, error: null }],
    });

    await reviewAccessRequest(client, "admin-1", 4, { status: "approved", adminNotes: "Listo" });

    expect(writes.map((write) => write.table)).toEqual(["access_requests", "platform_audit", "commercial_events"]);
    expect(writes[0].payload).toMatchObject({ status: "approved", admin_notes: "Listo" });
    expect(writes[0].payload).not.toHaveProperty("plan_id");
    expect(writes[1].payload).toMatchObject({
      action: "request_status",
      club_id: 1,
      actor_id: "admin-1",
      before: { status: "pending" },
      after: { status: "approved", adminNotes: "Listo" },
    });
    expect(writes[2].payload).toMatchObject({
      event_type: "request_approved",
      club_id: 1,
      actor_id: "admin-1",
      payload: { requestId: 4 },
    });
  });

  it("pasar a revisión no registra una aprobación", async () => {
    const { client, writes } = scripted({
      access_requests: [
        { data: { id: 4, club_id: 1, status: "pending", admin_notes: null }, error: null },
        { data: { id: 4 }, error: null },
      ],
      platform_audit: [{ data: { id: 9 }, error: null }],
    });

    await reviewAccessRequest(client, "admin-1", 4, { status: "in_review", adminNotes: null });

    expect(writes.map((write) => write.table)).toEqual(["access_requests", "platform_audit"]);
  });

  it("cambiar de plan no modifica el vencimiento", async () => {
    const { client, writes } = scripted({
      plans: [
        { data: { id: 2, code: "legacy", kind: "legacy" }, error: null },
        { data: { id: 1, code: "trial", kind: "trial" }, error: null },
      ],
      club_plan_assignments: [
        { data: { plan_id: 1, starts_at: "2026-01-01T00:00:00Z", ends_at: "2026-02-01T00:00:00Z", status: "active" }, error: null },
        { data: { club_id: 8 }, error: null },
      ],
      platform_audit: [{ data: { id: 3 }, error: null }],
      commercial_events: [{ data: { id: 2 }, error: null }],
    });

    await changeClubPlan(client, "admin-1", 8, "legacy");

    expect(Object.keys(writes[0].payload as object)).toEqual(["plan_id", "assigned_by", "updated_at"]);
    expect(writes[0].payload).toMatchObject({ plan_id: 2 });
    expect(writes[1].payload).toMatchObject({
      action: "plan_changed",
      before: { code: "trial", endsAt: "2026-02-01T00:00:00Z" },
      after: { code: "legacy", endsAt: "2026-02-01T00:00:00Z" },
    });
    expect(writes[2].payload).toMatchObject({
      event_type: "converted_off_trial",
      club_id: 8,
      actor_id: "admin-1",
      payload: { fromCode: "trial", toCode: "legacy" },
    });
  });

  it("salir de Legacy no es una conversión de Trial", async () => {
    const { client, writes } = scripted({
      plans: [
        { data: { id: 3, code: "club", kind: "commercial" }, error: null },
        { data: { id: 1, code: "legacy", kind: "legacy" }, error: null },
      ],
      club_plan_assignments: [
        { data: { plan_id: 1, starts_at: "2026-01-01T00:00:00Z", ends_at: null, status: "active" }, error: null },
        { data: { club_id: 8 }, error: null },
      ],
      platform_audit: [{ data: { id: 3 }, error: null }],
    });

    await changeClubPlan(client, "admin-1", 8, "club");

    expect(writes.map((write) => write.table)).toEqual(["club_plan_assignments", "platform_audit"]);
  });

  it("extender solo escribe ends_at", async () => {
    const { client, writes } = scripted({
      club_plan_assignments: [
        { data: { starts_at: "2026-01-01T00:00:00Z", ends_at: null, plan_id: 1, status: "active" }, error: null },
        { data: { club_id: 8 }, error: null },
      ],
      platform_audit: [{ data: { id: 3 }, error: null }],
    });

    await extendClubPlan(client, "admin-1", 8, "2026-03-01T03:00:00.000Z");

    expect(Object.keys(writes[0].payload as object)).toEqual(["ends_at", "updated_at"]);
    expect(writes[1].payload).toMatchObject({
      action: "assignment_extended",
      before: { endsAt: null },
      after: { endsAt: "2026-03-01T03:00:00.000Z" },
    });
  });

  it("un módulo no acepta un tope numérico", async () => {
    const { client, writes } = scripted({
      capability_keys: [{ data: { key: "module_classes", kind: "module", label: "Clases" }, error: null }],
    });

    const error = await setCapabilityOverride(client, "admin-1", 8, {
      capabilityKey: "module_classes",
      enabled: true,
      limit: 4,
      reason: "Prueba",
      endsAt: null,
    }).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(PlatformPlanError);
    expect(error).toMatchObject({ status: 400 });
    expect(writes).toEqual([]);
  });

  it("rechaza un estado que le corresponde al complejo", () => {
    expect(() => parseRequestReview({ status: "pending" })).toThrow(PlatformPlanError);
    expect(() => parseRequestReview({ status: "cancelled" })).toThrow(PlatformPlanError);
    expect(parseRequestReview({ status: "approved", adminNotes: "  " })).toEqual({
      status: "approved",
      adminNotes: null,
    });
  });

  it("exige un plan para la asignación", () => {
    expect(() => parsePlanAssignment({})).toThrow(/Elegí un plan/);
    expect(parsePlanAssignment({ planCode: "Legacy" })).toBe("legacy");
  });
});
