export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { loadAmericanoView, movePendingMatch, saveMatchScore } from "@/lib/americano/service";
import { assertRequestModule } from "@/lib/clubs/modules";
import { createClient } from "@/lib/supabase/server";

type RouteParams = { params: { id: string; matchId: string } };

export async function PATCH(request: Request, { params }: RouteParams) {
  const moduleDenied = await assertRequestModule();
  if (moduleDenied) return moduleDenied;
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const tournamentId = Number(params.id);
  const matchId = Number(params.matchId);
  if (!Number.isInteger(tournamentId) || !Number.isInteger(matchId)) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }
  const body = await request.json().catch(() => ({}));
  if (body.courtId != null && body.start) {
    try {
      await movePendingMatch(supabase, tournamentId, matchId, Number(body.courtId), String(body.start));
      return NextResponse.json(await loadAmericanoView(supabase, tournamentId));
    } catch (error) {
      const message = error instanceof Error ? error.message : "No se pudo mover el partido.";
      return NextResponse.json({ error: message }, { status: 400 });
    }
  }
  const clear = Boolean(body.clear);
  const points1 = clear ? null : Number(body.points1);
  const points2 = clear ? null : Number(body.points2);
  try {
    await saveMatchScore(supabase, tournamentId, matchId, points1, points2);
    return NextResponse.json(await loadAmericanoView(supabase, tournamentId));
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo guardar el resultado.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
