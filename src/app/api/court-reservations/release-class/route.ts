export const dynamic = "force-dynamic";
import { publicFailureMessage } from "@/lib/api-error";
import { NextResponse } from "next/server";
import { createRepositories } from "@/lib/repository-factory";
import { reservationsClosed } from "@/lib/court-reservation-http";
import { ClassRequestError } from "@/lib/class-request-error";
import { setClassOnSlot } from "@/lib/court-class-slot";
import { assertRequestModule } from "@/lib/clubs/modules";

/** Cancela una clase de ese horario. Las otras clases del día quedan. */
export async function POST(request: Request) {
  const moduleDenied = await assertRequestModule();
  if (moduleDenied) return moduleDenied;
  const closed = await reservationsClosed();
  if (closed) return closed;
  try {
    const body = await request.json();
    const slotId = Number(body.slot_id);
    const sessionId = Number(body.session_id);
    if (!Number.isInteger(slotId) || slotId <= 0 || !Number.isInteger(sessionId) || sessionId <= 0) {
      return NextResponse.json({ error: "Elegí la clase" }, { status: 400 });
    }
    const repos = await createRepositories();
    await setClassOnSlot(repos, slotId, sessionId, "cancel");
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof ClassRequestError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("POST /court-reservations/release-class error:", error);
    return NextResponse.json(
      { error: publicFailureMessage(error) },
      { status: 500 }
    );
  }
}
