export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { requirePlayerSession, playerApiError } from "@/lib/player-accounts/require-player";
import { listPlayerBookings } from "@/lib/player-accounts/booking";

export async function GET() {
  try {
    const session = await requirePlayerSession();
    if (!session.ok) return session.response;
    return NextResponse.json({ bookings: await listPlayerBookings(session.user.id) });
  } catch (error) {
    return playerApiError(error);
  }
}
