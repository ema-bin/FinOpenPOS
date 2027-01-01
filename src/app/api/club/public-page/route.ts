export const dynamic = "force-dynamic";
import { publicFailureMessage } from "@/lib/api-error";
export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { clubIdForUser } from "@/lib/clubs/actor-club";
import { loadPublicAdminView, savePublicAdminView, slugAvailable } from "@/lib/public-portal/store";

async function actorClubId() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  return clubIdForUser(createServiceClient(), user.id);
}

export async function GET(request: Request) {
  try {
    const clubId = await actorClubId();
    if (!clubId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const url = new URL(request.url);
    const slug = url.searchParams.get("slug");
    const service = createServiceClient();
    if (slug != null) {
      return NextResponse.json(await slugAvailable(service, clubId, slug));
    }
    return NextResponse.json({ page: await loadPublicAdminView(service, clubId) });
  } catch (error) {
    return NextResponse.json(
      { error: publicFailureMessage(error) },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const clubId = await actorClubId();
    if (!clubId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
    const page = await savePublicAdminView(createServiceClient(), clubId, body);
    return NextResponse.json({ page });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "No se pudo guardar la página pública" },
      { status: 400 }
    );
  }
}
