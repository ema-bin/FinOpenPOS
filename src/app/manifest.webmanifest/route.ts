import { PLAYER_MANIFEST } from "@/lib/pwa/manifest";

export const dynamic = "force-dynamic";

export function GET() {
  return Response.json(PLAYER_MANIFEST, {
    headers: {
      "Cache-Control": "public, max-age=0, must-revalidate",
    },
  });
}
