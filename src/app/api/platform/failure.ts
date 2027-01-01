import { NextResponse } from "next/server";
import { publicFailureMessage } from "@/lib/api-error";
import { CommercialEventError } from "@/lib/clubs/commercial-events";
import { PlanAccessError } from "@/lib/clubs/effective-plan";
import { PlatformError } from "@/lib/clubs/platform";
import { PlatformPlanError } from "@/lib/clubs/platform-plan";

export function platformFailure(error: unknown) {
  if (
    error instanceof PlatformPlanError
    || error instanceof PlatformError
    || error instanceof PlanAccessError
    || error instanceof CommercialEventError
  ) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  return NextResponse.json(
    { error: publicFailureMessage(error) },
    { status: 500 },
  );
}
