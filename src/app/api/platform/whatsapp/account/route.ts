export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import { GET as getCentralAccount } from "@/app/api/club/whatsapp/account/route";

export async function GET() {
  return getCentralAccount();
}
