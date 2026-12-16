import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/require-permission";
import { ClubContextError, clubIdForUser } from "@/lib/clubs/actor-club";
import { createServiceClient } from "@/lib/supabase/service";
import {
  findWhatsAppAccountForClub,
  resolveAccessToken,
} from "@/lib/whatsapp-cloud/accounts";
import type { ClubWhatsAppAccount } from "@/lib/whatsapp-cloud/types";

export type ClubWhatsAppAccess =
  | {
      ok: true;
      userId: string;
      clubId: number;
      account: ClubWhatsAppAccount;
      accessToken: string;
    }
  | { ok: false; response: NextResponse };

/**
 * Autoriza whatsapp.manage, resuelve el club activo y la cuenta WhatsApp asociada.
 * Nunca expone el token al caller HTTP.
 */
export async function requireClubWhatsAppAccess(): Promise<ClubWhatsAppAccess> {
  const auth = await requirePermission("whatsapp.manage");
  if (!auth.ok) return auth;

  const supabase = createServiceClient();
  let clubId: number;
  try {
    clubId = await clubIdForUser(supabase, auth.userId);
  } catch (error) {
    if (error instanceof ClubContextError) {
      return {
        ok: false,
        response: NextResponse.json({ error: error.message }, { status: error.status }),
      };
    }
    throw error;
  }

  let account: ClubWhatsAppAccount | null;
  try {
    account = await findWhatsAppAccountForClub(supabase, clubId);
  } catch (error) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: error instanceof Error ? error.message : "Error al leer WhatsApp" },
        { status: 500 }
      ),
    };
  }

  if (!account) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error:
            "Este complejo no tiene una cuenta de WhatsApp Cloud asociada. Pedile a soporte que vincule el Phone Number ID.",
        },
        { status: 404 }
      ),
    };
  }

  if (account.status !== "enabled") {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "La integración de WhatsApp está deshabilitada para este complejo" },
        { status: 403 }
      ),
    };
  }

  let accessToken: string;
  try {
    accessToken = resolveAccessToken(account);
  } catch (error) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: error instanceof Error ? error.message : "No se pudieron resolver las credenciales" },
        { status: 503 }
      ),
    };
  }

  return { ok: true, userId: auth.userId, clubId, account, accessToken };
}
