export const dynamic = "force-dynamic";
import { publicFailureMessage } from "@/lib/api-error";

import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/require-permission";
import { ClubContextError, clubIdForUser } from "@/lib/clubs/actor-club";
import { assertRequestModule } from "@/lib/clubs/modules";
import { CLASSES_TOURNAMENTS_SCRIPT, missingSchema } from "@/lib/finance/class-tournament-charges";
import { createServiceClient } from "@/lib/supabase/service";
import { parsePrizePercent, PRIZE_PERCENT_ERROR } from "@/lib/tournament-prize";

type RouteParams = { params: { id: string } };

function failure(error: unknown) {
  const status = error instanceof ClubContextError ? error.status : 500;
  return NextResponse.json({ error: status === 500 ? publicFailureMessage(error) : error instanceof Error ? error.message : "Internal server error" }, { status });
}

function dbFailure(error: { code?: string; message: string }) {
  return missingSchema(error)
    ? NextResponse.json({ error: `Falta aplicar ${CLASSES_TOURNAMENTS_SCRIPT}` }, { status: 503 })
    : NextResponse.json({ error: publicFailureMessage(error) }, { status: 500 });
}

/** percent null = el torneo usa el porcentaje general del complejo. */
export async function GET(_request: Request, { params }: RouteParams) {
  const moduleDenied = await assertRequestModule();
  if (moduleDenied) return moduleDenied;
  try {
    const auth = await requirePermission("tournaments.manage", "read");
    if (!auth.ok) return auth.response;
    const service = createServiceClient();
    const clubId = await clubIdForUser(service, auth.userId);
    const [tournament, club] = await Promise.all([
      service.from("tournaments").select("prize_percent").eq("id", Number(params.id)).eq("club_id", clubId).maybeSingle(),
      service.from("clubs").select("tournament_prize_percent").eq("id", clubId).single(),
    ]);
    if (tournament.error) return dbFailure(tournament.error);
    if (club.error) return dbFailure(club.error);
    if (!tournament.data) return NextResponse.json({ error: "No se encontró el torneo" }, { status: 404 });
    return NextResponse.json({
      percent: tournament.data.prize_percent == null ? null : Number(tournament.data.prize_percent),
      clubPercent: Number(club.data.tournament_prize_percent),
    });
  } catch (error) {
    return failure(error);
  }
}

export async function PATCH(request: Request, { params }: RouteParams) {
  const moduleDenied = await assertRequestModule();
  if (moduleDenied) return moduleDenied;
  try {
    const auth = await requirePermission("tournaments.manage");
    if (!auth.ok) return auth.response;
    const body = (await request.json().catch(() => null)) as { percent?: unknown } | null;
    const percent = body?.percent === null ? null : parsePrizePercent(body?.percent);
    if (percent == null && body?.percent !== null) {
      return NextResponse.json({ error: PRIZE_PERCENT_ERROR }, { status: 400 });
    }
    const service = createServiceClient();
    const clubId = await clubIdForUser(service, auth.userId);
    const { data, error } = await service
      .from("tournaments")
      .update({ prize_percent: percent })
      .eq("id", Number(params.id))
      .eq("club_id", clubId)
      .select("id")
      .maybeSingle();
    if (error) return dbFailure(error);
    if (!data) return NextResponse.json({ error: "No se encontró el torneo" }, { status: 404 });
    return NextResponse.json({ percent });
  } catch (error) {
    return failure(error);
  }
}
