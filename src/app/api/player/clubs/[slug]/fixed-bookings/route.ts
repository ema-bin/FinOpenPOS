export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { listPlayerFixedBookings } from "@/lib/player-accounts/booking";
import { globalPlayerAccountFlags } from "@/lib/player-accounts/flags";
import { playerApiError } from "@/lib/player-accounts/require-player";

/** Pública porque la llama la página del complejo; sin sesión o sin ficha devuelve una lista vacía. */
export async function GET(_request: Request, { params }: { params: { slug: string } }) {
  try {
    if (!globalPlayerAccountFlags().accounts) return NextResponse.json({ fixedBookings: [] });
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ fixedBookings: [] });
    return NextResponse.json({ fixedBookings: await listPlayerFixedBookings(user.id, params.slug) });
  } catch (error) {
    return playerApiError(error);
  }
}
