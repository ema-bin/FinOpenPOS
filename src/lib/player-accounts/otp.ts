import { randomUUID } from "node:crypto";
import { createServiceClient } from "@/lib/supabase/service";
import { sendWhatsAppTemplateMessage } from "@/lib/whatsapp-cloud/send-template";
import { whatsappAccessToken, whatsappCentralPhoneNumberId } from "@/lib/whatsapp-cloud/config";
import { playerAccountsMockMessaging } from "./flags";
import { normalizePhone } from "./phones";
import { generateOtpCode, hashIp, hashOtp, safeEqualHex } from "./tokens";
import { PlayerAccountError } from "./types";
import { recordPlayerAccountAudit } from "./audit";

const OTP_TTL_MS = 5 * 60_000;
const RESEND_WAIT_MS = 60_000;
const MAX_ATTEMPTS = 5;

export async function sendPhoneOtp(input: { userId: string; phone: string; ip?: string | null; clubOtpEnabled: boolean }) {
  if (!input.clubOtpEnabled && !playerAccountsMockMessaging()) {
    throw new PlayerAccountError("La verificación por WhatsApp no está disponible ahora.", 503, "otp_disabled");
  }
  const phone = normalizePhone(input.phone);
  if (!phone.e164) throw new PlayerAccountError("Revisá el teléfono e intentá de nuevo.", 400, "invalid_phone");

  const service = createServiceClient();
  const { data: last } = await service
    .from("player_phone_otp_challenges")
    .select("created_at")
    .eq("user_id", input.userId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (last?.created_at && Date.now() - new Date(last.created_at).getTime() < RESEND_WAIT_MS) {
    throw new PlayerAccountError("Esperá un minuto antes de pedir otro código.", 429, "otp_rate_limited");
  }

  await service
    .from("player_phone_otp_challenges")
    .update({ consumed_at: new Date().toISOString() })
    .eq("user_id", input.userId)
    .is("consumed_at", null);

  const id = randomUUID();
  const code = generateOtpCode();
  const { error } = await service.from("player_phone_otp_challenges").insert({
    id,
    user_id: input.userId,
    phone_e164: phone.e164,
    code_hash: hashOtp(id, code),
    expires_at: new Date(Date.now() + OTP_TTL_MS).toISOString(),
    max_attempts: MAX_ATTEMPTS,
    ip_hash: hashIp(input.ip),
  });
  if (error) throw new PlayerAccountError("No pudimos generar el código.", 500, "otp_create_failed");

  const template = (process.env.WHATSAPP_OTP_TEMPLATE ?? "").trim();
  const language = (process.env.WHATSAPP_OTP_TEMPLATE_LANG ?? "es_AR").trim();
  let delivered = false;
  if (playerAccountsMockMessaging()) {
    delivered = true;
  } else if (template && whatsappAccessToken() && whatsappCentralPhoneNumberId()) {
    const result = await sendWhatsAppTemplateMessage({
      phoneNumberId: whatsappCentralPhoneNumberId(),
      accessToken: whatsappAccessToken(),
      toWaId: phone.e164.replace(/\D/g, ""),
      templateName: template,
      languageCode: language,
      bodyParameters: [{ type: "text", text: code }],
    });
    delivered = result.ok;
    if (!result.ok) throw new PlayerAccountError("No pudimos enviar el código por WhatsApp.", 502, "otp_send_failed");
  } else {
    throw new PlayerAccountError("Falta configurar la plantilla de WhatsApp para el código.", 503, "otp_not_configured");
  }

  await recordPlayerAccountAudit({
    actorId: input.userId,
    userId: input.userId,
    action: "otp_sent",
    detail: { delivered, mock: playerAccountsMockMessaging() },
  });

  return {
    challengeId: id,
    expiresInSeconds: OTP_TTL_MS / 1000,
    mockCode: playerAccountsMockMessaging() ? code : undefined,
  };
}

export async function verifyPhoneOtp(input: { userId: string; challengeId: string; code: string }) {
  const service = createServiceClient();
  const { data: challenge } = await service
    .from("player_phone_otp_challenges")
    .select("*")
    .eq("id", input.challengeId)
    .eq("user_id", input.userId)
    .maybeSingle();
  if (!challenge) throw new PlayerAccountError("El código no es válido.", 400, "otp_invalid");
  if (challenge.consumed_at) throw new PlayerAccountError("Ese código ya se usó.", 400, "otp_used");
  if (new Date(challenge.expires_at).getTime() < Date.now()) throw new PlayerAccountError("El código venció.", 400, "otp_expired");
  if (Number(challenge.attempts) >= Number(challenge.max_attempts)) {
    throw new PlayerAccountError("Superaste el máximo de intentos.", 429, "otp_attempts");
  }

  const ok = safeEqualHex(challenge.code_hash, hashOtp(challenge.id, input.code.trim()));
  await service
    .from("player_phone_otp_challenges")
    .update({ attempts: Number(challenge.attempts) + 1, consumed_at: ok ? new Date().toISOString() : null })
    .eq("id", challenge.id);
  if (!ok) throw new PlayerAccountError("El código no es correcto.", 400, "otp_invalid");

  const now = new Date().toISOString();
  await service
    .from("player_accounts")
    .update({ phone_e164: challenge.phone_e164, phone_verified_at: now, updated_at: now })
    .eq("user_id", input.userId);
  await recordPlayerAccountAudit({ actorId: input.userId, userId: input.userId, action: "otp_verified" });
  return { phone: challenge.phone_e164 as string, verifiedAt: now };
}
