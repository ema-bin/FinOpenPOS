export const dynamic = "force-dynamic";
import { publicFailureMessage } from "@/lib/api-error";

import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/require-permission";
import { ClubContextError, clubIdForUser } from "@/lib/clubs/actor-club";
import { CLASSES_TOURNAMENTS_SCRIPT, missingSchema } from "@/lib/finance/class-tournament-charges";
import { createServiceClient } from "@/lib/supabase/service";
import { parsePrizePercent, PRIZE_PERCENT_ERROR } from "@/lib/tournament-prize";

function failure(error: unknown) {
  const status = error instanceof ClubContextError ? error.status : 500;
  return NextResponse.json({ error: status === 500 ? publicFailureMessage(error) : error instanceof Error ? error.message : "Internal server error" }, { status });
}

function dbFailure(error: { code?: string; message: string }) {
  return missingSchema(error)
    ? NextResponse.json({ error: `Falta aplicar ${CLASSES_TOURNAMENTS_SCRIPT}` }, { status: 503 })
    : NextResponse.json({ error: publicFailureMessage(error) }, { status: 500 });
}

export async function GET() {
  try {
    const auth = await requirePermission("users.manage", "read");
    if (!auth.ok) return auth.response;
    const service = createServiceClient();
    const clubId = await clubIdForUser(service, auth.userId);
    const { data, error } = await service.from("clubs").select("tournament_prize_percent").eq("id", clubId).single();
    if (error) return dbFailure(error);
    return NextResponse.json({ percent: Number(data.tournament_prize_percent) });
  } catch (error) {
    return failure(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requirePermission("users.manage");
    if (!auth.ok) return auth.response;
    const body = (await request.json().catch(() => null)) as { percent?: unknown } | null;
    const percent = parsePrizePercent(body?.percent);
    if (percent == null) return NextResponse.json({ error: PRIZE_PERCENT_ERROR }, { status: 400 });
    const service = createServiceClient();
    const clubId = await clubIdForUser(service, auth.userId);
    const { error } = await service.from("clubs").update({ tournament_prize_percent: percent }).eq("id", clubId);
    if (error) return dbFailure(error);
    return NextResponse.json({ percent });
  } catch (error) {
    return failure(error);
  }
}
