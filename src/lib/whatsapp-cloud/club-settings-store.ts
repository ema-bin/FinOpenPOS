import type { SupabaseClient } from "@supabase/supabase-js";
import { whatsappCentralPhoneNumber } from "@/lib/whatsapp-cloud/config";
import {
  effectiveClubName,
  type ClubWhatsAppSettingsInput,
  type ClubWhatsAppSettingsView,
} from "@/lib/whatsapp-cloud/club-settings";
import {
  buildClubWhatsAppLink,
  clubLinkMessage,
  generatePublicCode,
} from "@/lib/whatsapp-cloud/conversation/club-link";

export const CONVERSATIONS_SCRIPT = "scripts/add-whatsapp-conversations.sql";

export class ClubWhatsAppSettingsError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "ClubWhatsAppSettingsError";
  }
}

function fail(error: { code?: string; message: string }): never {
  const missingSchema = ["42P01", "42703", "PGRST204", "PGRST205"].includes(error.code ?? "");
  if (missingSchema || /club_whatsapp_settings/.test(error.message)) {
    throw new ClubWhatsAppSettingsError(`Falta aplicar ${CONVERSATIONS_SCRIPT}`, 503);
  }
  throw new ClubWhatsAppSettingsError(error.message, 500);
}

type SettingsRow = {
  enabled: boolean;
  publicly_listed: boolean;
  public_name: string | null;
  public_code: string;
};

async function ensureSettingsRow(service: SupabaseClient, clubId: number): Promise<SettingsRow> {
  const columns = "enabled, publicly_listed, public_name, public_code";
  const existing = await service.from("club_whatsapp_settings").select(columns).eq("club_id", clubId).maybeSingle();
  if (existing.error) fail(existing.error);
  if (existing.data) return existing.data as SettingsRow;

  for (let attempt = 0; attempt < 5; attempt++) {
    const created = await service
      .from("club_whatsapp_settings")
      .upsert(
        { club_id: clubId, public_code: generatePublicCode() },
        { onConflict: "club_id", ignoreDuplicates: true }
      )
      .select(columns);
    if (!created.error) {
      const row = Array.isArray(created.data) ? created.data[0] : null;
      if (row) return row as SettingsRow;
      const again = await service.from("club_whatsapp_settings").select(columns).eq("club_id", clubId).maybeSingle();
      if (again.error) fail(again.error);
      if (again.data) return again.data as SettingsRow;
    } else if (created.error.code !== "23505") {
      fail(created.error);
    }
  }
  throw new ClubWhatsAppSettingsError("No se pudo generar el código del complejo", 500);
}

async function loadClub(service: SupabaseClient, clubId: number) {
  const { data, error } = await service.from("clubs").select("name, city, province").eq("id", clubId).maybeSingle();
  if (error) fail(error);
  if (!data) throw new ClubWhatsAppSettingsError("No se encontró el complejo", 404);
  return data as { name: string; city: string | null; province: string | null };
}

function toView(club: { name: string; city: string | null; province: string | null }, row: SettingsRow): ClubWhatsAppSettingsView {
  const name = effectiveClubName({ publicName: row.public_name, clubName: club.name });
  return {
    enabled: row.enabled,
    publiclyListed: row.publicly_listed,
    publicName: row.public_name,
    clubName: club.name,
    city: club.city,
    province: club.province,
    publicCode: row.public_code,
    prefilledMessage: clubLinkMessage(name, row.public_code),
    link: buildClubWhatsAppLink(whatsappCentralPhoneNumber(), name, row.public_code),
  };
}

export async function loadClubWhatsAppSettings(
  service: SupabaseClient,
  clubId: number
): Promise<ClubWhatsAppSettingsView> {
  const club = await loadClub(service, clubId);
  const row = await ensureSettingsRow(service, clubId);
  return toView(club, row);
}

export async function saveClubWhatsAppSettings(
  service: SupabaseClient,
  clubId: number,
  input: ClubWhatsAppSettingsInput
): Promise<ClubWhatsAppSettingsView> {
  await ensureSettingsRow(service, clubId);
  const stamp = new Date().toISOString();

  const clubUpdate = await service
    .from("clubs")
    .update({ city: input.city, province: input.province, updated_at: stamp })
    .eq("id", clubId);
  if (clubUpdate.error) fail(clubUpdate.error);

  const settingsUpdate = await service
    .from("club_whatsapp_settings")
    .update({
      enabled: input.enabled,
      publicly_listed: input.publiclyListed,
      public_name: input.publicName,
      updated_at: stamp,
    })
    .eq("club_id", clubId);
  if (settingsUpdate.error) fail(settingsUpdate.error);

  return loadClubWhatsAppSettings(service, clubId);
}
