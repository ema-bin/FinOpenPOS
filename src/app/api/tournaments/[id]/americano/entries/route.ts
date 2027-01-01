export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { addPlayerEntry, AMERICANO_SCHEMA_MESSAGE, loadAmericanoView, removePlayerEntry } from "@/lib/americano/service";
import { assertRequestModule } from "@/lib/clubs/modules";
import { validateCategoryEligibility } from "@/lib/tournament-category-eligibility";
import { createRepositories } from "@/lib/repository-factory";
import { createClient } from "@/lib/supabase/server";

type RouteParams = { params: { id: string } };

async function userClient() {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return { supabase, user };
}

export async function POST(request: Request, { params }: RouteParams) {
  const moduleDenied = await assertRequestModule();
  if (moduleDenied) return moduleDenied;
  const { supabase, user } = await userClient();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const tournamentId = Number(params.id);
  const body = await request.json().catch(() => ({}));
  const playerId = Number(body.playerId);
  if (!Number.isInteger(tournamentId) || !Number.isInteger(playerId)) {
    return NextResponse.json({ error: "Jugador inválido" }, { status: 400 });
  }
  try {
    const repos = await createRepositories();
    const tournament = await repos.tournaments.findById(tournamentId);
    const player = await repos.players.findById(playerId);
    if (!tournament || !player) return NextResponse.json({ error: "No se encontró el jugador o el torneo." }, { status: 404 });
    const eligibility = await validateCategoryEligibility(tournament, player, null, repos.categories);
    if (!eligibility.ok) return NextResponse.json({ error: eligibility.error }, { status: 400 });
    await addPlayerEntry(supabase, tournamentId, playerId, user.id);
    return NextResponse.json(await loadAmericanoView(supabase, tournamentId));
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo inscribir.";
    return NextResponse.json({ error: message }, { status: message === AMERICANO_SCHEMA_MESSAGE ? 503 : 400 });
  }
}

export async function DELETE(request: Request, { params }: RouteParams) {
  const moduleDenied = await assertRequestModule();
  if (moduleDenied) return moduleDenied;
  const { supabase, user } = await userClient();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const tournamentId = Number(params.id);
  const playerId = Number(new URL(request.url).searchParams.get("playerId"));
  if (!Number.isInteger(tournamentId) || !Number.isInteger(playerId)) {
    return NextResponse.json({ error: "Jugador inválido" }, { status: 400 });
  }
  try {
    await removePlayerEntry(supabase, tournamentId, playerId);
    return NextResponse.json(await loadAmericanoView(supabase, tournamentId));
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo quitar.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
