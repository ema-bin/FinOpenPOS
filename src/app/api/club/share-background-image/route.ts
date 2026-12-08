export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { clubIdForUser } from "@/lib/clubs/actor-club";

export async function GET() {
  try {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const service = createServiceClient();
    const clubId = await clubIdForUser(service, user.id);
    const { data, error } = await service
      .from("clubs")
      .select("share_background_url")
      .eq("id", clubId)
      .maybeSingle();
    if (error || !data?.share_background_url) {
      return NextResponse.json({ error: "Sin imagen" }, { status: 404 });
    }
    const upstream = await fetch(String(data.share_background_url));
    if (!upstream.ok) return NextResponse.json({ error: "Sin imagen" }, { status: 404 });
    const bytes = await upstream.arrayBuffer();
    return new NextResponse(bytes, {
      headers: {
        "Content-Type": upstream.headers.get("content-type") || "image/jpeg",
        "Cache-Control": "private, no-cache",
      },
    });
  } catch {
    return NextResponse.json({ error: "Sin imagen" }, { status: 404 });
  }
}
