export const dynamic = "force-dynamic";
import { publicFailureMessage } from "@/lib/api-error";

import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
import { PlatformError, requirePlatformAdmin } from "@/lib/clubs/platform";

export async function GET() {
  try {
    await requirePlatformAdmin();
    const { data, error } = await createServiceClient()
      .from("plans")
      .select("code, name, kind")
      .order("name", { ascending: true });
    if (error) {
      const missing = error.code === "42P01" || error.code === "PGRST205" || /plans/i.test(error.message);
      return NextResponse.json(
        { error: missing ? "Falta aplicar scripts/add-commercial-plans.sql en la base." : publicFailureMessage(error) },
        { status: missing ? 503 : 500 }
      );
    }

    const plans = [...(data ?? [])].sort((a, b) => {
      if (a.code === "legacy") return -1;
      if (b.code === "legacy") return 1;
      return a.name.localeCompare(b.name, "es");
    });
    return NextResponse.json({ plans });
  } catch (error) {
    if (error instanceof PlatformError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json(
      { error: publicFailureMessage(error) },
      { status: 500 }
    );
  }
}
