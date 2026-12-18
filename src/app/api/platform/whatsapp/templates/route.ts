export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import {
  GET as listCentralTemplates,
  POST as createCentralTemplate,
} from "@/app/api/club/whatsapp/templates/route";

export async function GET() {
  return listCentralTemplates();
}

export async function POST(request: Request) {
  return createCentralTemplate(request);
}
