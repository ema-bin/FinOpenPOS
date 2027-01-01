export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { loadAmericanoView, startAmericano } from "@/lib/americano/service";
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
    const warnings = await startAmericano(supabase, tournamentId, Boolean(body.confirmWarnings));
    if (warnings.length > 0) {
      return NextResponse.json({ error: "El fixture tiene desbalances. Confirmá para iniciar igual.", warnings }, { status: 409 });
    }
    return NextResponse.json(await loadAmericanoView(supabase, tournamentId));
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo iniciar.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
