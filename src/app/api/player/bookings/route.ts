export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { requirePlayerSession, playerApiError } from "@/lib/player-accounts/require-player";
import { listAllPlayerFixedBookings, listPlayerBookings } from "@/lib/player-accounts/booking";

export async function GET() {
  try {
    const session = await requirePlayerSession();
    if (!session.ok) return session.response;
    const [bookings, fixedBookings] = await Promise.all([
      listPlayerBookings(session.user.id),
      listAllPlayerFixedBookings(session.user.id),
    ]);
    return NextResponse.json({ bookings, fixedBookings });
  } catch (error) {
    return playerApiError(error);
  }
}
