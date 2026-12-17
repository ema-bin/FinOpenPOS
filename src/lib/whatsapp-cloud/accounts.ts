import type { SupabaseClient } from "@supabase/supabase-js";
import {
  WHATSAPP_TEST_TOKEN_REF,
  WHATSAPP_TOKEN_REF,
  whatsappAccessToken,
  whatsappTestAccessToken,
} from "@/lib/whatsapp-cloud/config";
import type { ClubWhatsAppAccount } from "@/lib/whatsapp-cloud/types";

const ACCOUNT_SELECT =
  "id, club_id, phone_number_id, waba_id, display_phone_number, access_token_ref, status, is_test_mode";

export async function findWhatsAppAccountByPhoneNumberId(
  supabase: SupabaseClient,
  phoneNumberId: string
): Promise<ClubWhatsAppAccount | null> {
  const { data, error } = await supabase
    .from("club_whatsapp_accounts")
    .select(ACCOUNT_SELECT)
    .eq("phone_number_id", phoneNumberId)
    .maybeSingle();

  if (error) {
    console.error("[whatsapp-cloud] no se pudo leer la cuenta", {
      phoneNumberId,
      code: error.code,
      message: error.message,
    });
    throw new Error("No se pudo resolver la cuenta de WhatsApp");
  }
  return (data as ClubWhatsAppAccount | null) ?? null;
}

/** Cuenta WhatsApp del complejo (una por club en esta etapa). */
export async function findWhatsAppAccountForClub(
  supabase: SupabaseClient,
  clubId: number
): Promise<ClubWhatsAppAccount | null> {
  const { data, error } = await supabase
    .from("club_whatsapp_accounts")
    .select(ACCOUNT_SELECT)
    .eq("club_id", clubId)
    .order("id", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("[whatsapp-cloud] no se pudo leer la cuenta del club", {
      clubId,
      code: error.code,
      message: error.message,
    });
    throw new Error("No se pudo resolver la cuenta de WhatsApp del complejo");
  }
  return (data as ClubWhatsAppAccount | null) ?? null;
}

/** Vista segura para el frontend (sin access_token_ref). */
export function toPublicWhatsAppAccount(account: ClubWhatsAppAccount) {
  return {
    id: account.id,
    clubId: account.club_id,
    phoneNumberId: account.phone_number_id,
    wabaId: account.waba_id,
    displayPhoneNumber: account.display_phone_number,
    status: account.status,
    isTestMode: account.is_test_mode,
    hasCredentials: Boolean(account.access_token_ref?.trim()),
  };
}

/**
 * Resuelve el access token de la cuenta.
 * env:WHATSAPP_TEST_ACCESS_TOKEN solo con is_test_mode=true;
 * env:WHATSAPP_ACCESS_TOKEN (token permanente de producción) solo con is_test_mode=false.
 */
export function resolveAccessToken(account: ClubWhatsAppAccount): string {
  const ref = (account.access_token_ref ?? "").trim();
  if (!ref) {
    throw new Error("La cuenta de WhatsApp no tiene credenciales configuradas");
  }
  if (ref === WHATSAPP_TEST_TOKEN_REF) {
    if (!account.is_test_mode) {
      throw new Error("Las credenciales de prueba solo se pueden usar en modo test");
    }
    const token = whatsappTestAccessToken();
    if (!token) {
      throw new Error("Falta WHATSAPP_TEST_ACCESS_TOKEN en el servidor");
    }
    return token;
  }
  if (ref === WHATSAPP_TOKEN_REF) {
    if (account.is_test_mode) {
      throw new Error("Las credenciales de producción no se usan en modo test");
    }
    const token = whatsappAccessToken();
    if (!token) {
      throw new Error("Falta WHATSAPP_ACCESS_TOKEN en el servidor");
    }
    return token;
  }
  throw new Error("Referencia de credenciales no soportada en esta etapa");
}

export function isAccountReadyForInbound(account: ClubWhatsAppAccount | null): boolean {
  return Boolean(account && account.status === "enabled");
}
