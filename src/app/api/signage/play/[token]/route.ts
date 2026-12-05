export const dynamic = "force-dynamic";
// Un GET sin otra operación no marca la ruta como dinámica de verdad: Next cachea el fetch a la base.
export const revalidate = 0;
export const fetchCache = "force-no-store";
import { NextResponse } from "next/server";
import { playbackForToken } from "@/lib/signage/data";
import { signageHttpError, signageUnavailable } from "@/lib/signage/guard";
import { isDigitalSignageEnabledServer } from "@/lib/signage-flag";

type Params = { params: { token: string } };

export async function GET(request: Request, { params }: Params) {
  if (!isDigitalSignageEnabledServer()) return signageUnavailable();
  try {
    const revision = new URL(request.url).searchParams.get("revision");
    return NextResponse.json(await playbackForToken(params.token, revision), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return signageHttpError(error);
  }
}
