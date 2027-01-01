export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { AMERICANO_SCHEMA_MESSAGE, generateAndStore, loadAmericanoView } from "@/lib/americano/service";
import { assertRequestModule } from "@/lib/clubs/modules";
import { createClient } from "@/lib/supabase/server";

type RouteParams = { params: { id: string } };

export async function POST(request: Request, { params }: RouteParams) {
  const moduleDenied = await assertRequestModule();
  if (moduleDenied) return moduleDenied;
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const tournamentId = Number(params.id);
  if (!Number.isInteger(tournamentId)) return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  const body = await request.json().catch(() => ({}));
  try {
    const result = await generateAndStore(supabase, tournamentId, user.id, Boolean(body.acknowledgeConflicts));
    if (!result.stored) {
      return NextResponse.json({
        error: "Hay canchas ocupadas en ese horario. Confirmá si igual querés usar ese cronograma.",
        conflicts: result.conflicts,
      }, { status: 409 });
    }
    const view = await loadAmericanoView(supabase, tournamentId);
    return NextResponse.json({ ...view, conflicts: result.conflicts });
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo generar el fixture.";
    return NextResponse.json({ error: message }, { status: message === AMERICANO_SCHEMA_MESSAGE ? 503 : 400 });
  }
}
