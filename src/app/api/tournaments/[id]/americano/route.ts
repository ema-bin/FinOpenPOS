import { publicFailureMessage } from "@/lib/api-error";
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { AMERICANO_SCHEMA_MESSAGE, isAmericanoSchemaError, loadAmericanoView, saveAmericanoConfig } from "@/lib/americano/service";
import { assertRequestModule } from "@/lib/clubs/modules";
import { createClient } from "@/lib/supabase/server";

type RouteParams = { params: { id: string } };

export async function GET(_request: Request, { params }: RouteParams) {
  const moduleDenied = await assertRequestModule();
  if (moduleDenied) return moduleDenied;
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const tournamentId = Number(params.id);
  if (!Number.isInteger(tournamentId)) return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  try {
    return NextResponse.json(await loadAmericanoView(supabase, tournamentId));
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo cargar el americano.";
    return NextResponse.json({ error: message }, { status: message === AMERICANO_SCHEMA_MESSAGE ? 503 : 400 });
  }
}

export async function PATCH(request: Request, { params }: RouteParams) {
  const moduleDenied = await assertRequestModule();
  if (moduleDenied) return moduleDenied;
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const tournamentId = Number(params.id);
  if (!Number.isInteger(tournamentId)) return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  try {
    const body = await request.json();
    await saveAmericanoConfig(supabase, tournamentId, body);
    return NextResponse.json(await loadAmericanoView(supabase, tournamentId));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Internal server error";
    const status = isAmericanoSchemaError({ message }) || message === AMERICANO_SCHEMA_MESSAGE ? 503 : 400;
    return NextResponse.json({ error: status >= 500 ? publicFailureMessage(error) : message }, { status });
  }
}
