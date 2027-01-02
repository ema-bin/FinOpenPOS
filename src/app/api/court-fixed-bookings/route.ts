export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { createRepositories } from "@/lib/repository-factory";
import { loadActorClubSchedule } from "@/lib/clubs/load-club";
import { readFixedBooking, reservationHttpError, reservationsClosed } from "@/lib/court-reservation-http";
import { assertRequestModule } from "@/lib/clubs/modules";
import { assertClubCanCreate } from "@/lib/clubs/plan-limits";
import { notifyFixedBookingCreated } from "@/lib/push/booking-events";

export async function GET() {
  const moduleDenied = await assertRequestModule();
  if (moduleDenied) return moduleDenied;
  const closed = await reservationsClosed();
  if (closed) return closed;
  try {
    const repos = await createRepositories();
    return NextResponse.json(await repos.courtReservations.listFixedBookings());
  } catch (error) {
    return reservationHttpError(error, "No se pudieron cargar los turnos fijos");
  }
}

export async function POST(request: Request) {
  const moduleDenied = await assertRequestModule();
  if (moduleDenied) return moduleDenied;
  const closed = await reservationsClosed();
  if (closed) return closed;
  try {
    await assertClubCanCreate();
    const club = await loadActorClubSchedule();
    const parsed = readFixedBooking(await request.json(), null, club);
    if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const repos = await createRepositories();
    const id = await repos.courtReservations.saveFixedBooking(parsed);
    await notifyFixedBookingCreated(id);
    return NextResponse.json({ id }, { status: 201 });
  } catch (error) {
    return reservationHttpError(error, "No se pudo guardar el turno fijo");
  }
}
