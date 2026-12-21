export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";
export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { isIsoDate } from "@/lib/class-time";
import { createServiceClient } from "@/lib/supabase/service";
import { getPublicClubAvailability } from "@/lib/public-portal/availability";
import { previewClubIdFromSession } from "@/lib/public-portal/preview";
import { allowPublicRequest, publicClientKey } from "@/lib/public-portal/rate-limit";
import { loadPublicClubProfile, resolvePublicClub } from "@/lib/public-portal/store";

function addDaysIso(date: string, days: number): string {
  const value = new Date(`${date}T12:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export async function GET(request: Request, { params }: { params: { slug: string } }) {
  if (!allowPublicRequest(`availability:${publicClientKey(request)}`, 40)) {
    return NextResponse.json({ error: "Demasiadas consultas. Probá de nuevo en un momento." }, { status: 429 });
  }

  try {
    const url = new URL(request.url);
    const date = url.searchParams.get("fecha") ?? url.searchParams.get("date") ?? "";
    if (!isIsoDate(date)) {
      return NextResponse.json({ error: "Indicá una fecha válida." }, { status: 400 });
    }
    const today = new Date().toISOString().slice(0, 10);
    if (date < addDaysIso(today, -1) || date > addDaysIso(today, 366)) {
      return NextResponse.json({ error: "La fecha está fuera del rango permitido." }, { status: 400 });
    }

    const courtRaw = url.searchParams.get("cancha") ?? url.searchParams.get("courtId");
    const courtId = courtRaw ? Number(courtRaw) : null;
    if (courtRaw && (!Number.isInteger(courtId) || (courtId ?? 0) <= 0)) {
      return NextResponse.json({ error: "Cancha inválida." }, { status: 400 });
    }

    const preview = url.searchParams.get("preview") === "1";
    const service = createServiceClient();
    const resolved = await resolvePublicClub(service, params.slug, {
      previewClubId: preview ? await previewClubIdFromSession() : null,
    });
    if (!resolved || resolved.redirectTo) {
      return NextResponse.json({ error: "No disponible" }, { status: 404 });
    }
    const profile = await loadPublicClubProfile(service, resolved.clubId);
    if (!profile?.availabilityEnabled) {
      return NextResponse.json({ error: "La disponibilidad no está publicada." }, { status: 404 });
    }
    if (courtId && !profile.courts.some((court) => court.id === courtId)) {
      return NextResponse.json({ error: "Cancha inválida." }, { status: 400 });
    }

    const availability = await getPublicClubAvailability(service, {
      clubId: resolved.clubId,
      date,
      courtId,
    });
    return NextResponse.json(
      { availability },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "No pudimos consultar los horarios en este momento." },
      { status: 500 }
    );
  }
}
