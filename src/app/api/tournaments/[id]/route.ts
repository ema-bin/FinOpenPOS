export const dynamic = 'force-dynamic'
import { NextResponse } from "next/server";
import { createRepositories } from "@/lib/repository-factory";
import { assertRequestModule } from "@/lib/clubs/modules";
import { isAmericanoFormat, isMinitorneoFormat, isTournamentFormat } from "@/lib/tournament-format";

type RouteParams = { params: { id: string } };

export async function GET(_req: Request, { params }: RouteParams) {
  const moduleDenied = await assertRequestModule();
  if (moduleDenied) return moduleDenied;
  try {
    const repos = await createRepositories();
    const id = Number(params.id);
    
    if (Number.isNaN(id)) {
      return NextResponse.json({ error: "Invalid id" }, { status: 400 });
    }

    const tournament = await repos.tournaments.findById(id);
    if (!tournament) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    return NextResponse.json(tournament);
  } catch (error) {
    if (error instanceof Error && error.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error("GET /tournaments/:id error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Internal server error' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request, { params }: RouteParams) {
  const moduleDenied = await assertRequestModule();
  if (moduleDenied) return moduleDenied;
  try {
    const repos = await createRepositories();
    const id = Number(params.id);
    
    if (Number.isNaN(id)) {
      return NextResponse.json({ error: "Invalid id" }, { status: 400 });
    }

    const body = await req.json();
    
    // Convertir cadenas vacías a null para fechas opcionales
    const normalizeDate = (date: string | null | undefined): string | null => {
      if (!date || date.trim() === "") return null;
      return date;
    };

    const normalizedBody: Record<string, unknown> = {
      ...body,
      start_date: body.start_date !== undefined ? normalizeDate(body.start_date) : undefined,
      end_date: body.end_date !== undefined ? normalizeDate(body.end_date) : undefined,
      registration_deadline: body.registration_deadline !== undefined ? normalizeDate(body.registration_deadline) : undefined,
    };

    if (body.format !== undefined) {
      if (!isTournamentFormat(body.format)) {
        return NextResponse.json({ error: "Formato inválido" }, { status: 400 });
      }
      const existingForFormat = await repos.tournaments.findById(id);
      if (!existingForFormat) {
        return NextResponse.json({ error: "Not found" }, { status: 404 });
      }
      if (existingForFormat.status !== "draft") {
        delete normalizedBody.format;
      }
    }
    if (body.points_target !== undefined) {
      const existingForPoints = await repos.tournaments.findById(id);
      if (existingForPoints && existingForPoints.status !== "draft") {
        return NextResponse.json({ error: "Los puntos a alcanzar quedan fijos una vez iniciado el torneo." }, { status: 400 });
      }
    }

    const existing = await repos.tournaments.findById(id);
    const nextFormat = isTournamentFormat(normalizedBody.format)
      ? normalizedBody.format
      : existing?.format;

    if (nextFormat === "master" || isAmericanoFormat(nextFormat)) {
      normalizedBody.is_puntuable = false;
      normalizedBody.is_grand_prix = false;
    } else if (body.is_grand_prix !== undefined || body.is_puntuable !== undefined) {
      const puntuable =
        body.is_puntuable !== undefined ? Boolean(body.is_puntuable) : (existing?.is_puntuable ?? false);
      const grandPrix =
        body.is_grand_prix !== undefined ? Boolean(body.is_grand_prix) : (existing?.is_grand_prix ?? false);
      normalizedBody.is_grand_prix = puntuable && grandPrix;
      if (body.is_puntuable === false) {
        normalizedBody.is_grand_prix = false;
      }
    }
    if (isMinitorneoFormat(nextFormat) || isAmericanoFormat(nextFormat)) {
      normalizedBody.has_super_tiebreak = false;
    }

    const tournament = await repos.tournaments.update(id, normalizedBody);

    return NextResponse.json(tournament);
  } catch (error) {
    if (error instanceof Error && error.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error("PATCH /tournaments/:id error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Internal server error' },
      { status: 500 }
    );
  }
}

export async function DELETE(_req: Request, { params }: RouteParams) {
  const moduleDenied = await assertRequestModule();
  if (moduleDenied) return moduleDenied;
  try {
    const repos = await createRepositories();
    const id = Number(params.id);
    if (Number.isNaN(id)) {
      return NextResponse.json({ error: "Invalid id" }, { status: 400 });
    }
    const existing = await repos.tournaments.findById(id);
    if (!existing) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    await repos.tournaments.cancel(id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const message = error instanceof Error ? error.message : "No se pudo cancelar el torneo.";
    const status = message === "Not found" ? 404 : message === "El torneo ya está cancelado." ? 400 : 500;
    console.error("DELETE /tournaments/:id error:", error);
    return NextResponse.json({ error: message === "Not found" ? "Not found" : message }, { status });
  }
}
