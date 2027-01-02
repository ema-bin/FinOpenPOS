export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { createRepositories } from "@/lib/repository-factory";
import { loadActorClubSchedule } from "@/lib/clubs/load-club";
import {
  readFixedBooking,
  reservationHttpError,
  reservationsClosed,
} from "@/lib/court-reservation-http";
import { assertRequestModule } from "@/lib/clubs/modules";
import { loadFixedBookingNotice, notifyFixedBookingCancelled } from "@/lib/push/booking-events";

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  const moduleDenied = await assertRequestModule();
  if (moduleDenied) return moduleDenied;
  const closed = await reservationsClosed();
  if (closed) return closed;
  try {
    const id = Number(params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: "No se encontró el turno fijo" }, { status: 400 });
    }
    const parsed = readFixedBooking(await request.json(), id, await loadActorClubSchedule());
    if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const repos = await createRepositories();
    await repos.courtReservations.saveFixedBooking(parsed);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return reservationHttpError(error, "No se pudo guardar el turno fijo");
  }
}

export async function DELETE(_request: Request, { params }: { params: { id: string } }) {
  const moduleDenied = await assertRequestModule();
  if (moduleDenied) return moduleDenied;
  const closed = await reservationsClosed();
  if (closed) return closed;
  try {
    const id = Number(params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: "No se encontró el turno fijo" }, { status: 400 });
    }
    const repos = await createRepositories();
    const previous = await loadFixedBookingNotice(id);
    await repos.courtReservations.deactivateFixedBooking(id);
    await notifyFixedBookingCancelled(previous ? { id, ...previous } : null);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return reservationHttpError(error, "No se pudo desactivar el turno fijo");
  }
}
