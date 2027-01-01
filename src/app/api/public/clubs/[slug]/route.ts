export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";
export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
import { previewClubIdFromSession } from "@/lib/public-portal/preview";
import { allowPublicRequestShared, publicClientKey } from "@/lib/public-portal/rate-limit";
import { loadPublicClubProfile, resolvePublicClub } from "@/lib/public-portal/store";

export async function GET(request: Request, { params }: { params: { slug: string } }) {
  if (!(await allowPublicRequestShared(`club:${publicClientKey(request)}`))) {
    return NextResponse.json({ error: "Demasiadas consultas. Probá de nuevo en un momento." }, { status: 429 });
  }

  try {
    const url = new URL(request.url);
    const preview = url.searchParams.get("preview") === "1";
    const service = createServiceClient();
    const resolved = await resolvePublicClub(service, params.slug, {
      previewClubId: preview ? await previewClubIdFromSession() : null,
    });
    if (!resolved) return NextResponse.json({ error: "No disponible" }, { status: 404 });
    if (resolved.redirectTo) {
      return NextResponse.json({ redirectTo: resolved.redirectTo }, { status: 409 });
    }
    const profile = await loadPublicClubProfile(service, resolved.clubId);
    if (!profile) return NextResponse.json({ error: "No disponible" }, { status: 404 });
    return NextResponse.json(
      { club: profile },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("GET /api/public/clubs error:", error);
    return NextResponse.json(
      { error: "No se pudo cargar el complejo" },
      { status: 500 }
    );
  }
}
