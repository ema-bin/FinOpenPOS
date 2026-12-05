import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { CommercialEventError, recordCommercialEvent } from "@/lib/clubs/commercial-events";

function client(result: { data: unknown; error: { code?: string; message: string } | null }) {
  const writes: Array<{ op: string; payload: unknown }> = [];
  const service = {
    from() {
      let op = "select";
      let payload: unknown;
      const builder = {
        select() {
          return builder;
        },
        insert(value: unknown) {
          op = "insert";
          payload = value;
          return builder;
        },
        update(value: unknown) {
          op = "update";
          payload = value;
          return builder;
        },
        delete() {
          op = "delete";
          return builder;
        },
        maybeSingle() {
          writes.push({ op, payload });
          return Promise.resolve(result);
        },
      };
      return builder;
    },
  };
  return { service: service as unknown as SupabaseClient, writes };
}

describe("eventos comerciales", () => {
  it("solo inserta el evento", async () => {
    const { service, writes } = client({ data: { id: 1 }, error: null });
    await recordCommercialEvent(service, {
      type: "plan_viewed",
      clubId: 4,
      actorId: "user-1",
      payload: { code: "trial", kind: "trial" },
    });
    expect(writes).toEqual([
      {
        op: "insert",
        payload: {
          event_type: "plan_viewed",
          club_id: 4,
          actor_id: "user-1",
          payload: { code: "trial", kind: "trial" },
        },
      },
    ]);
  });

  it("avisa si falta la tabla y no inventa una fila", async () => {
    const { service, writes } = client({
      data: null,
      error: { code: "PGRST205", message: "commercial_events" },
    });
    const error = await recordCommercialEvent(service, {
      type: "trial_activated",
      clubId: 4,
      actorId: "user-1",
    }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(CommercialEventError);
    expect(error).toMatchObject({
      status: 503,
      missing: true,
      message: "Falta aplicar scripts/add-commercial-events.sql en la base.",
    });
    expect(writes[0].op).toBe("insert");
  });
});
