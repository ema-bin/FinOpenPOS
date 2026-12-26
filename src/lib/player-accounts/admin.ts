import { createServiceClient } from "@/lib/supabase/service";
import { namesCompatible } from "./names";
import { maskPhone, phonesMatch } from "./phones";
import { loadClubPlayers } from "./links";
import { PlayerAccountError } from "./types";

export type AccountBadge = "unlinked" | "invited" | "pending" | "linked" | "suspended";

export async function clubAccountOverview(clubId: number) {
  const service = createServiceClient();
  const [{ data: links }, { data: requests }, { data: invitations }] = await Promise.all([
    service.from("player_account_links").select("id, player_id, user_id, status, method, linked_at").eq("club_id", clubId),
    service.from("player_link_requests").select("id, candidate_player_id, status, user_id").eq("club_id", clubId).eq("status", "PENDING"),
    service
      .from("player_link_invitations")
      .select("id, player_id, status, kind, expires_at")
      .eq("club_id", clubId)
      .in("status", ["ACTIVE", "SCANNED"]),
  ]);

  const byPlayer: Record<number, { badge: AccountBadge; linkId: number | null; invitationId: number | null; method: string | null; linkedAt: string | null }> = {};
  for (const link of links ?? []) {
    const playerId = Number(link.player_id);
    if (link.status === "ACTIVE") {
      byPlayer[playerId] = { badge: "linked", linkId: Number(link.id), invitationId: null, method: link.method, linkedAt: link.linked_at };
    } else if (link.status === "SUSPENDED" && byPlayer[playerId]?.badge !== "linked") {
      byPlayer[playerId] = { badge: "suspended", linkId: Number(link.id), invitationId: null, method: link.method, linkedAt: link.linked_at };
    }
  }
  for (const invitation of invitations ?? []) {
    const playerId = Number(invitation.player_id);
    if (!byPlayer[playerId] || byPlayer[playerId].badge === "unlinked") {
      byPlayer[playerId] = {
        badge: "invited",
        linkId: byPlayer[playerId]?.linkId ?? null,
        invitationId: Number(invitation.id),
        method: invitation.kind,
        linkedAt: null,
      };
    } else if (byPlayer[playerId]) {
      byPlayer[playerId].invitationId = Number(invitation.id);
    }
  }
  for (const request of requests ?? []) {
    if (!request.candidate_player_id) continue;
    const playerId = Number(request.candidate_player_id);
    if (!byPlayer[playerId] || byPlayer[playerId].badge === "unlinked" || byPlayer[playerId].badge === "invited") {
      byPlayer[playerId] = {
        badge: "pending",
        linkId: byPlayer[playerId]?.linkId ?? null,
        invitationId: byPlayer[playerId]?.invitationId ?? null,
        method: null,
        linkedAt: null,
      };
    }
  }

  return {
    pendingCount: (requests ?? []).length,
    players: byPlayer,
  };
}

export async function adminRequestInbox(clubId: number) {
  const service = createServiceClient();
  const { data: requests, error } = await service
    .from("player_link_requests")
    .select("*")
    .eq("club_id", clubId)
    .eq("status", "PENDING")
    .order("created_at", { ascending: true });
  if (error) throw new PlayerAccountError("No pudimos leer las solicitudes.", 500, "request_list_failed");

  const players = await loadClubPlayers(clubId);
  const inbox = [];
  for (const request of requests ?? []) {
    const { data: account } = await service
      .from("player_accounts")
      .select("first_name, last_name, email, phone_e164, phone_verified_at")
      .eq("user_id", request.user_id)
      .maybeSingle();
    const candidates = players
      .filter((player) => {
        if (request.candidate_player_id && player.id === Number(request.candidate_player_id)) return true;
        const phoneHit = phonesMatch(request.declared_phone_e164, player.phoneE164 || player.phone);
        const nameHit = namesCompatible(request.declared_first_name, request.declared_last_name, player.firstName, player.lastName);
        return phoneHit || nameHit;
      })
      .slice(0, 8)
      .map((player) => ({
        id: player.id,
        firstName: player.firstName,
        lastName: player.lastName,
        phone: player.phone,
        alreadyLinked: Boolean(player.activeLinkUserId),
        nameMatch: namesCompatible(request.declared_first_name, request.declared_last_name, player.firstName, player.lastName),
        phoneMatch: phonesMatch(request.declared_phone_e164, player.phoneE164 || player.phone),
      }));

    inbox.push({
      id: request.id,
      method: request.method,
      createdAt: request.created_at,
      matchCase: request.match_case,
      matchConfidence: request.match_confidence,
      declaredFirstName: request.declared_first_name,
      declaredLastName: request.declared_last_name,
      declaredPhone: request.declared_phone_e164,
      phoneVerified: request.phone_verified,
      accountFirstName: account?.first_name ?? null,
      accountLastName: account?.last_name ?? null,
      accountEmail: account?.email ?? null,
      accountPhoneMasked: maskPhone(account?.phone_e164),
      candidates,
    });
  }
  return inbox;
}

export async function searchClubPlayers(clubId: number, query: string) {
  const players = await loadClubPlayers(clubId);
  const term = query.trim().toLowerCase();
  return players
    .filter((player) => `${player.firstName} ${player.lastName} ${player.phone ?? ""}`.toLowerCase().includes(term))
    .slice(0, 20)
    .map((player) => ({
      id: player.id,
      firstName: player.firstName,
      lastName: player.lastName,
      phone: player.phone,
      alreadyLinked: Boolean(player.activeLinkUserId),
    }));
}
