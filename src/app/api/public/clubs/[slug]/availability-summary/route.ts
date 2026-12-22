export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";
export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { isIsoDate } from "@/lib/class-time";
import { createServiceClient } from "@/lib/supabase/service";
import { getPublicClubAvailability } from "@/lib/public-portal/availability";
import { addDaysIso, todayInZone } from "@/lib/public-portal/dates";
import { previewClubIdFromSession } from "@/lib/public-portal/preview";
import { allowPublicRequest, publicClientKey } from "@/lib/public-portal/rate-limit";
import { loadPublicClubProfile, resolvePublicClub } from "@/lib/public-portal/store";
import {
  AVAILABILITY_SUMMARY_MAX_DAYS,
  dayAvailabilityLevel,
  type PublicAvailabilityDaySummary,
} from "@/lib/public-portal/summary";

export async function GET(request: Request, { params }: { params: { slug: string } }) {
  if (!allowPublicRequest(`availability-summary:${publicClientKey(request)}`, 20)) {
    return NextResponse.json({ error: "Demasiadas consultas. Probá de nuevo en un momento." }, { status: 429 });
  }

  try {
    const url = new URL(request.url);
    const start = url.searchParams.get("desde") ?? url.searchParams.get("start") ?? "";
    const end = url.searchParams.get("hasta") ?? url.searchParams.get("end") ?? "";
    if (!isIsoDate(start) || !isIsoDate(end) || end < start) {
      return NextResponse.json({ error: "Indicá un rango de fechas válido." }, { status: 400 });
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

    const today = todayInZone(profile.timeZone);
    const from = start < today ? today : start;
    const maxEnd = addDaysIso(from, AVAILABILITY_SUMMARY_MAX_DAYS - 1);
    const to = end > maxEnd ? maxEnd : end;
    const days: PublicAvailabilityDaySummary[] = [];
    for (let date = from; date <= to; date = addDaysIso(date, 1)) {
      const availability = await getPublicClubAvailability(service, {
        clubId: resolved.clubId,
        date,
        courtId,
      });
      const availableSlots = availability.slots.filter((slot) => slot.state === "available").length;
      days.push({
        date,
        availableSlots,
        status: availability.status,
        level: dayAvailabilityLevel(availability.status, availableSlots),
      });
    }

    return NextResponse.json(
      { days, timeZone: profile.timeZone },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "No pudimos consultar los horarios en este momento." },
      { status: 500 }
    );
  }
}
