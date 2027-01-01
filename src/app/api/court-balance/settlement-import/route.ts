import { publicFailureMessage } from "@/lib/api-error";
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/require-permission";
import { ClubContextError, clubIdForUser } from "@/lib/clubs/actor-club";
import { createServiceClient } from "@/lib/supabase/service";
import {
  CredentialsKeyError,
  decryptAccessToken,
  loadCredentialsKey,
} from "@/lib/finance/credentials";
import { importReadySettlements } from "@/lib/finance/import-settlements";
import { MercadoPagoError } from "@/lib/finance/mercadopago-settlement";
import {
  loadMercadoPagoCourtData,
  MercadoPagoSetupError,
  paymentCredentialStatus,
} from "@/lib/finance/payment-credentials";

function failure(error: unknown) {
  if (error instanceof ClubContextError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  if (error instanceof MercadoPagoSetupError) {
    return NextResponse.json({ error: error.message }, { status: 503 });
  }
  if (error instanceof CredentialsKeyError || error instanceof MercadoPagoError) {
    return NextResponse.json({ error: error.message }, { status: error instanceof CredentialsKeyError ? 503 : 502 });
  }
  const message = error instanceof Error ? error.message : "Internal server error";
  const status = message === "Unauthorized" ? 401 : message === "Forbidden" ? 403 : 500;
  return NextResponse.json({ error: status >= 500 ? publicFailureMessage(error) : message }, { status });
}

export async function POST(request: Request) {
  try {
    const config = await requirePermission("users.manage");
    const auth = config.ok || config.response.status === 401
      ? config
      : await requirePermission("finance.manage");
    if (!auth.ok) return auth.response;
    const body = (await request.json().catch(() => null)) as { paymentMethodId?: unknown } | null;
    const paymentMethodId = Number(body?.paymentMethodId);
    if (!Number.isInteger(paymentMethodId) || paymentMethodId <= 0) {
      return NextResponse.json({ error: "Elegí un medio de pago." }, { status: 400 });
    }

    const service = createServiceClient();
    const clubId = await clubIdForUser(service, auth.userId);
    const data = await loadMercadoPagoCourtData(service, clubId);
    const method = data.methods.find((row) => row.id === paymentMethodId);
    if (!method) {
      return NextResponse.json({ error: "Ese medio de pago no está en este complejo." }, { status: 404 });
    }
    const listed = paymentCredentialStatus([method], data.credentials);
    if (listed.length === 0) {
      return NextResponse.json({ error: "Ese medio no está marcado como Mercado Pago." }, { status: 400 });
    }
    const stored = data.credentials.find((row) => row.payment_method_id === paymentMethodId);
    if (!listed[0].configured || !stored) {
      return NextResponse.json({ error: "Ese medio no tiene access token." }, { status: 400 });
    }

    const token = decryptAccessToken(
      {
        ciphertext: stored.ciphertext,
        iv: stored.iv,
        tag: stored.tag,
        keyVersion: stored.keyVersion,
      },
      loadCredentialsKey(),
    );
    const result = await importReadySettlements(service, {
      clubId,
      paymentMethodId,
      userId: auth.userId,
      token,
    });
    return NextResponse.json(result);
  } catch (error) {
    return failure(error);
  }
}
