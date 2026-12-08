export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

import { NextResponse } from "next/server";
import { AMERICANO_SCHEMA_MESSAGE, isAmericanoSchemaError, loadAmericanoBoard } from "@/lib/americano/service";
import { createServiceClient } from "@/lib/supabase/service";

type Params = { params: { id: string } };

export async function GET(_request: Request, { params }: Params) {
  const tournamentId = Number(params.id);
  if (!Number.isInteger(tournamentId)) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }
  try {
    const supabase = createServiceClient();
    const { data, error } = await supabase.from("tournaments").select("name").eq("id", tournamentId).maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return NextResponse.json({ error: "Este torneo no está disponible" }, { status: 404 });
    const board = await loadAmericanoBoard(supabase, tournamentId, String(data.name ?? "Americano"));
    return NextResponse.json(board, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo cargar el tablero.";
    if (message === "Este torneo no es un americano.") {
      return NextResponse.json({ error: "Este torneo no está disponible" }, { status: 404 });
    }
    const status = isAmericanoSchemaError({ message }) || message === AMERICANO_SCHEMA_MESSAGE ? 503 : 500;
    return NextResponse.json({ error: status === 503 ? AMERICANO_SCHEMA_MESSAGE : "No se pudo cargar el tablero." }, { status });
  }
}
