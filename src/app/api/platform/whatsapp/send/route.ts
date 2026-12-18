export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import { POST as sendCentralMessage } from "@/app/api/club/whatsapp/send/route";

export async function POST(request: Request) {
  return sendCentralMessage(request);
}
