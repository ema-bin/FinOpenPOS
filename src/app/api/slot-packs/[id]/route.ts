export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { createRepositories } from "@/lib/repository-factory";
import { slotCreditHttpError } from "@/lib/slot-credit-rpc";
import { assertRequestModule } from "@/lib/clubs/modules";

type RouteParams = { params: { id: string } };

export async function PATCH(request: Request, { params }: RouteParams) {
  const moduleDenied = await assertRequestModule();
  if (moduleDenied) return moduleDenied;
  try {
    const packId = Number(params.id);
    if (!Number.isInteger(packId) || packId <= 0) {
      return NextResponse.json({ error: "Venta inválida" }, { status: 400 });
    }
    const body = await request.json().catch(() => ({}));
    const paymentMethodId = Number(body.payment_method_id);
    if (!Number.isInteger(paymentMethodId) || paymentMethodId <= 0) {
      return NextResponse.json({ error: "Elegí un medio de pago" }, { status: 400 });
    }

    const repos = await createRepositories();
    await repos.slotCredits.updatePaymentMethod(packId, paymentMethodId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("PATCH /slot-packs/[id] error:", error);
    return slotCreditHttpError(error, "No se pudo actualizar el medio de pago");
  }
}
