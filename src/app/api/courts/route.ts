export const dynamic = 'force-dynamic'
import { NextResponse } from "next/server";
import { createRepositories } from "@/lib/repository-factory";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { clubIdForUser } from "@/lib/clubs/actor-club";
import { assertWithinPlan, planLimitResponse } from "@/lib/clubs/plan-limits";

export async function GET() {
  try {
    const repos = await createRepositories();
    const courts = await repos.courts.findAll(true); // Solo canchas activas
    return NextResponse.json(courts);
  } catch (error) {
    if (error instanceof Error && error.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error("GET /courts error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Internal server error" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const repos = await createRepositories();
    const body = (await request.json().catch(() => null)) as { name?: unknown; is_active?: unknown } | null;
    const name = String(body?.name ?? "").trim();
    if (!name) return NextResponse.json({ error: "Name is required" }, { status: 400 });

    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const service = createServiceClient();
    const clubId = await clubIdForUser(service, user.id);
    await assertWithinPlan(service, clubId, "courts", 1);

    const court = await repos.courts.create({
      name,
      is_active: body?.is_active === false ? false : true,
    });
    return NextResponse.json(court, { status: 201 });
  } catch (error) {
    const limited = planLimitResponse(error);
    if (limited) return limited;
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("POST /courts error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Internal server error" },
      { status: 500 }
    );
  }
}
