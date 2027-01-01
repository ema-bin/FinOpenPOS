export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";
export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
import { allowPublicRequestShared, publicClientKey } from "@/lib/public-portal/rate-limit";
import { listPublicClubsBySlugs, searchListedClubs } from "@/lib/public-portal/store";

export async function GET(request: Request) {
  if (!(await allowPublicRequestShared(`clubs:${publicClientKey(request)}`))) {
    return NextResponse.json({ error: "Demasiadas consultas. Probá de nuevo en un momento." }, { status: 429 });
  }

  try {
    const url = new URL(request.url);
    const service = createServiceClient();
    const slugs = url.searchParams.get("slugs");
    if (slugs) {
      const clubs = await listPublicClubsBySlugs(service, slugs.split(","));
      return NextResponse.json({ clubs, nextOffset: null });
    }
    const result = await searchListedClubs(service, {
      q: url.searchParams.get("q") ?? "",
      province: url.searchParams.get("province") ?? "",
      city: url.searchParams.get("city") ?? "",
      amenity: url.searchParams.get("amenity") ?? "",
      offset: Number(url.searchParams.get("offset") ?? "0"),
      limit: Number(url.searchParams.get("limit") ?? "12"),
    });
    return NextResponse.json(result);
  } catch (error) {
    console.error("GET /api/public/clubs error:", error);
    return NextResponse.json(
      { error: "No se pudieron cargar los complejos" },
      { status: 500 }
    );
  }
}
