export const dynamic = "force-dynamic";
import { publicFailureMessage } from "@/lib/api-error";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { clubIdForUser } from "@/lib/clubs/actor-club";
import { assertWithinPlan, planLimitResponse } from "@/lib/clubs/plan-limits";

const STATUS_VALUES = ["active", "inactive", "all"] as const;

export async function GET(request: Request) {
  try {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const url = new URL(request.url);
    const statusParam = url.searchParams.get("status") ?? "active";
    const status = STATUS_VALUES.includes(statusParam as (typeof STATUS_VALUES)[number])
      ? (statusParam as (typeof STATUS_VALUES)[number])
      : "active";

    const selectWithPublic = `
          id,
          name,
          image_url,
          target_url,
          description,
          is_active,
          ordering,
          created_at,
          show_on_public_page
        `;
    const selectBasic = `
          id,
          name,
          image_url,
          target_url,
          description,
          is_active,
          ordering,
          created_at
        `;

    let query = supabase
      .from("advertisements")
      .select(selectWithPublic)
      .order("ordering", { ascending: true });

    if (status === "active") {
      query = query.eq("is_active", true);
    } else if (status === "inactive") {
      query = query.eq("is_active", false);
    }

    let { data, error } = await query;
    if (error && (error.code === "42703" || error.code === "PGRST204")) {
      let fallback = supabase.from("advertisements").select(selectBasic).order("ordering", { ascending: true });
      if (status === "active") fallback = fallback.eq("is_active", true);
      else if (status === "inactive") fallback = fallback.eq("is_active", false);
      const retry = await fallback;
      data = retry.data as typeof data;
      error = retry.error;
    }

    if (error) {
      console.error("GET /advertisements error:", error);
      return NextResponse.json(
        { error: publicFailureMessage(error) || "No se pudieron cargar las publicidades" },
        { status: 500 }
      );
    }

    return NextResponse.json(data ?? []);
  } catch (error) {
    console.error("GET /advertisements error:", error);
    return NextResponse.json(
      { error: publicFailureMessage(error) },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const name = String(body.name ?? "").trim();
    const imageUrl = String(body.image_url ?? "").trim();

    if (!name) {
      return NextResponse.json({ error: "Name is required" }, { status: 400 });
    }

    if (!imageUrl) {
      return NextResponse.json({ error: "Image URL is required" }, { status: 400 });
    }

    const service = createServiceClient();
    const clubId = await clubIdForUser(service, user.id);
    await assertWithinPlan(service, clubId, "advertisements", 1);

    const insertRow = {
      user_uid: user.id,
      name,
      image_url: imageUrl,
      target_url: body.target_url ?? null,
      description: body.description ?? null,
      ordering: body.ordering ?? 0,
      is_active: body.is_active ?? true,
      show_on_public_page: body.show_on_public_page === true,
    };
    let { data, error } = await supabase
      .from("advertisements")
      .insert(insertRow)
      .select(
        `
          id,
          name,
          image_url,
          target_url,
          description,
          is_active,
          ordering,
          created_at,
          show_on_public_page
        `
      )
      .single();
    if (error && (error.code === "42703" || error.code === "PGRST204")) {
      const { show_on_public_page: _ignored, ...basic } = insertRow;
      const retry = await supabase
        .from("advertisements")
        .insert(basic)
        .select(
          `
          id,
          name,
          image_url,
          target_url,
          description,
          is_active,
          ordering,
          created_at
        `
        )
        .single();
      data = retry.data as typeof data;
      error = retry.error;
    }

    if (error) {
      console.error("POST /advertisements error:", error);
      return NextResponse.json(
        { error: publicFailureMessage(error) || "Failed to create advertisement" },
        { status: 500 }
      );
    }

    return NextResponse.json(data, { status: 201 });
  } catch (error) {
    const limited = planLimitResponse(error);
    if (limited) return limited;
    console.error("POST /advertisements error:", error);
    return NextResponse.json(
      { error: publicFailureMessage(error) },
      { status: 500 }
    );
  }
}
