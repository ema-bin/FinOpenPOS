import { createServiceClient } from "@/lib/supabase/service";
import { getCurrentPlayerForClub } from "./current-player";
import { maskPhone } from "./phones";
import { PlayerAccountError, type PlayerAccountRecord } from "./types";
import { recordPlayerAccountAudit } from "./audit";

export type PlayerProfileDto = {
  firstName: string | null;
  lastName: string | null;
  email: string | null;
  emailVerified: boolean;
  avatarUrl: string | null;
  phone: string | null;
  phoneVerified: boolean;
  city: string | null;
  province: string | null;
  createdAt: string;
};

export type PlayerClubDto = {
  clubId: number;
  slug: string | null;
  name: string;
  city: string | null;
  province: string | null;
  logoUrl: string | null;
  category: string | null;
  femaleCategory: string | null;
  linkStatus: string;
  linkedAt: string | null;
};

export function toProfileDto(account: PlayerAccountRecord): PlayerProfileDto {
  return {
    firstName: account.first_name,
    lastName: account.last_name,
    email: account.email,
    emailVerified: account.email_verified,
    avatarUrl: account.avatar_url,
    phone: account.phone_e164,
    phoneVerified: Boolean(account.phone_verified_at),
    city: account.city,
    province: account.province,
    createdAt: account.created_at,
  };
}

export async function updatePlayerProfile(
  userId: string,
  input: { firstName?: string; lastName?: string; city?: string; province?: string; phone?: string }
) {
  const service = createServiceClient();
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (input.firstName != null) patch.first_name = input.firstName.trim() || null;
  if (input.lastName != null) patch.last_name = input.lastName.trim() || null;
  if (input.city != null) patch.city = input.city.trim() || null;
  if (input.province != null) patch.province = input.province.trim() || null;
  if (input.phone != null) {
    patch.phone_e164 = input.phone.trim() || null;
    patch.phone_verified_at = null;
  }
  const { data, error } = await service.from("player_accounts").update(patch).eq("user_id", userId).select("*").single();
  if (error) throw new PlayerAccountError("No pudimos guardar tu perfil.", 500, "profile_update_failed");
  await recordPlayerAccountAudit({
    actorId: userId,
    userId,
    action: "profile_updated",
    detail: {
      fields: Object.keys(patch).filter((key) => key !== "updated_at" && key !== "phone_verified_at"),
      phone: input.phone != null ? maskPhone(input.phone) : undefined,
    },
  });
  return toProfileDto(data as PlayerAccountRecord);
}

export async function listLinkedClubs(userId: string): Promise<PlayerClubDto[]> {
  const service = createServiceClient();
  const { data: links, error } = await service
    .from("player_account_links")
    .select("player_id, club_id, status, linked_at")
    .eq("user_id", userId)
    .in("status", ["ACTIVE", "SUSPENDED"]);
  if (error) throw new PlayerAccountError("No pudimos leer tus complejos.", 500, "clubs_read_failed");

  const result: PlayerClubDto[] = [];
  for (const link of links ?? []) {
    const clubId = Number(link.club_id);
    const current = link.status === "ACTIVE" ? await getCurrentPlayerForClub(userId, clubId) : null;
    const { data: page } = await service
      .from("club_public_pages")
      .select("slug, public_name, city, province, logo_url")
      .eq("club_id", clubId)
      .maybeSingle();
    const { data: club } = await service.from("clubs").select("name").eq("id", clubId).maybeSingle();
    result.push({
      clubId,
      slug: page?.slug ?? null,
      name: (page?.public_name || club?.name || "Complejo").trim(),
      city: page?.city ?? null,
      province: page?.province ?? null,
      logoUrl: page?.logo_url ?? null,
      category: current?.category ?? null,
      femaleCategory: current?.femaleCategory ?? null,
      linkStatus: link.status,
      linkedAt: link.linked_at,
    });
  }
  return result;
}

export async function listOwnRequests(userId: string) {
  const service = createServiceClient();
  const { data, error } = await service
    .from("player_link_requests")
    .select("id, club_id, status, method, created_at, public_message")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw new PlayerAccountError("No pudimos leer tus solicitudes.", 500, "requests_read_failed");
  const rows = [];
  for (const row of data ?? []) {
    const { data: page } = await service.from("club_public_pages").select("slug, public_name").eq("club_id", row.club_id).maybeSingle();
    rows.push({
      id: row.id,
      status: row.status,
      method: row.method,
      createdAt: row.created_at,
      message: row.public_message,
      clubName: page?.public_name ?? "Complejo",
      clubSlug: page?.slug ?? null,
    });
  }
  return rows;
}

export async function clubPlayerStatus(userId: string | null, slug: string) {
  const service = createServiceClient();
  const { data: page } = await service.from("club_public_pages").select("club_id, slug, public_name, enabled").eq("slug", slug).maybeSingle();
  if (!page?.enabled) throw new PlayerAccountError("No encontramos ese complejo.", 404, "club_not_found");
  if (!userId) {
    return { authenticated: false, linked: false, pending: false, clubName: page.public_name, clubSlug: page.slug };
  }
  const current = await getCurrentPlayerForClub(userId, Number(page.club_id));
  const { data: pending } = await service
    .from("player_link_requests")
    .select("id, public_message")
    .eq("user_id", userId)
    .eq("club_id", page.club_id)
    .eq("status", "PENDING")
    .maybeSingle();
  return {
    authenticated: true,
    linked: Boolean(current),
    pending: Boolean(pending),
    pendingMessage: pending?.public_message ?? null,
    clubName: page.public_name,
    clubSlug: page.slug,
    category: current?.category ?? null,
    femaleCategory: current?.femaleCategory ?? null,
  };
}

export function maskProfilePhone(phone: string | null): string | null {
  return maskPhone(phone);
}
