import type { SupabaseClient } from "@supabase/supabase-js";
import {
  WHATSAPP_TEST_TOKEN_REF,
  whatsappTestAccessToken,
} from "@/lib/whatsapp-cloud/config";
import type { ClubWhatsAppAccount } from "@/lib/whatsapp-cloud/types";

export async function findWhatsAppAccountByPhoneNumberId(
  supabase: SupabaseClient,
  phoneNumberId: string
): Promise<ClubWhatsAppAccount | null> {
  const { data, error } = await supabase
    .from("club_whatsapp_accounts")
    .select(
      "id, club_id, phone_number_id, waba_id, display_phone_number, access_token_ref, status, is_test_mode"
    )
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

/**
 * Resuelve el access token de la cuenta.
 * Solo permite env:WHATSAPP_TEST_ACCESS_TOKEN cuando is_test_mode=true.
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
  throw new Error("Referencia de credenciales no soportada en esta etapa");
}

export function isAccountReadyForInbound(account: ClubWhatsAppAccount | null): account is ClubWhatsAppAccount {
  return Boolean(account && account.status === "enabled");
}
