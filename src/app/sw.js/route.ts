import { buildServiceWorker } from "@/lib/pwa/service-worker";

export const dynamic = "force-dynamic";

/** La versión del worker sigue el deploy: cada despliegue nuevo lo actualiza. */
function workerVersion(): string {
  const commit = process.env.VERCEL_GIT_COMMIT_SHA?.trim();
  if (commit) return commit.slice(0, 12);
  return process.env.NEXT_PUBLIC_APP_VERSION?.trim() || "dev";
}

export function GET() {
  return new Response(buildServiceWorker(workerVersion()), {
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": "no-cache, no-store, must-revalidate",
      "Service-Worker-Allowed": "/",
    },
  });
}
