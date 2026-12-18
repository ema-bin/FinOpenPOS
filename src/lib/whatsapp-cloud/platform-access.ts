import { NextResponse } from "next/server";
import { PlatformError, requirePlatformMember } from "@/lib/clubs/platform";
import { createServiceClient } from "@/lib/supabase/service";
import {
  findWhatsAppAccountByPhoneNumberId,
  resolveAccessToken,
} from "@/lib/whatsapp-cloud/accounts";
import { whatsappCentralPhoneNumberId } from "@/lib/whatsapp-cloud/config";
import type { ClubWhatsAppAccount } from "@/lib/whatsapp-cloud/types";

export type PlatformWhatsAppAccess =
  | {
      ok: true;
      userId: string;
      clubId: number;
      account: ClubWhatsAppAccount;
      accessToken: string;
    }
  | { ok: false; response: NextResponse };

function denied(error: unknown) {
  if (error instanceof PlatformError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  return NextResponse.json(
    { error: error instanceof Error ? error.message : "No se pudo autorizar" },
    { status: 500 }
  );
}

/** Cuenta del número central. Solo administradores de la plataforma. */
export async function findCentralWhatsAppAccount(): Promise<ClubWhatsAppAccount | null> {
  const phoneNumberId = whatsappCentralPhoneNumberId();
  if (!phoneNumberId) return null;
  return findWhatsAppAccountByPhoneNumberId(createServiceClient(), phoneNumberId);
}

export async function requirePlatformWhatsAppAdmin(): Promise<
  { ok: true; userId: string } | { ok: false; response: NextResponse }
> {
  try {
    const { userId } = await requirePlatformMember();
    return { ok: true, userId };
  } catch (error) {
    return { ok: false, response: denied(error) };
  }
}

/**
 * Número central listo para enviar o administrar plantillas.
 * Los complejos no usan esta vía: ellos solo configuran su link y su visibilidad.
 */
export async function requirePlatformWhatsAppAccess(): Promise<PlatformWhatsAppAccess> {
  const auth = await requirePlatformWhatsAppAdmin();
  if (!auth.ok) return auth;

  let account: ClubWhatsAppAccount | null;
  try {
    account = await findCentralWhatsAppAccount();
  } catch (error) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: error instanceof Error ? error.message : "No se pudo leer el número central" },
        { status: 500 }
      ),
    };
  }

  if (!account) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "No está configurado el número central de WhatsApp" },
        { status: 503 }
      ),
    };
  }

  if (account.status !== "enabled") {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "El número central de WhatsApp está deshabilitado" },
        { status: 403 }
      ),
    };
  }

  try {
    return {
      ok: true,
      userId: auth.userId,
      clubId: account.club_id,
      account,
      accessToken: resolveAccessToken(account),
    };
  } catch (error) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: error instanceof Error ? error.message : "No se pudieron resolver las credenciales" },
        { status: 503 }
      ),
    };
  }
}
