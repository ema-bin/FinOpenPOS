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
        accountNameMatch: namesCompatible(account?.first_name, account?.last_name, player.firstName, player.lastName),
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

const AUDIT_LABELS: Record<string, string> = {
  player_login: "Ingresó",
  player_logout: "Cerró sesión",
  profile_updated: "Actualizó el perfil",
  otp_sent: "Pidió código de WhatsApp",
  otp_verified: "Verificó el teléfono",
  link_request_created: "Pidió vincular su ficha",
  link_request_cancelled: "Canceló la solicitud",
  link_request_rejected: "Solicitud rechazada",
  link_activated: "Ficha vinculada",
  link_suspended: "Vínculo suspendido",
  link_revoked: "Ficha desvinculada",
  invitation_created: "Invitación generada",
  invitation_accepted: "Aceptó la invitación",
  invitation_revoked: "Invitación anulada",
  qr_created: "QR generado",
  qr_scanned: "Escaneó el QR",
  booking_reserved: "Reservó un turno",
  booking_cancelled: "Canceló un turno",
};

export async function clubPlayerAudit(clubId: number, limit = 80, playerId?: number | null) {
  const service = createServiceClient();
  let linksQuery = service.from("player_account_links").select("user_id").eq("club_id", clubId);
  if (playerId != null) linksQuery = linksQuery.eq("player_id", playerId);
  const { data: links } = await linksQuery;
  const linkedUsers = Array.from(new Set((links ?? []).map((row) => String(row.user_id)).filter(Boolean)));

  let clubEventsQuery = service
    .from("player_account_audit")
    .select("id, actor_id, club_id, user_id, player_id, action, detail, created_at")
    .eq("club_id", clubId);
  if (playerId != null) clubEventsQuery = clubEventsQuery.eq("player_id", playerId);
  const clubEvents = await clubEventsQuery.order("created_at", { ascending: false }).limit(limit);
  if (clubEvents.error) {
    if (clubEvents.error.code === "42P01" || clubEvents.error.code === "PGRST205") return [];
    throw new PlayerAccountError("No pudimos leer la bitácora.", 500, "audit_read_failed");
  }

  let accountEvents: typeof clubEvents.data = [];
  if (linkedUsers.length > 0) {
    const extra = await service
      .from("player_account_audit")
      .select("id, actor_id, club_id, user_id, player_id, action, detail, created_at")
      .is("club_id", null)
      .in("user_id", linkedUsers)
      .order("created_at", { ascending: false })
      .limit(limit);
    if (!extra.error) accountEvents = extra.data ?? [];
  }

  const rows = [...(clubEvents.data ?? []), ...accountEvents]
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
    .slice(0, limit);

  const playerIds = Array.from(new Set(rows.map((row) => Number(row.player_id)).filter((id) => id > 0)));
  const names = new Map<number, string>();
  if (playerIds.length > 0) {
    const { data: players } = await service.from("players").select("id, first_name, last_name").eq("club_id", clubId).in("id", playerIds);
    for (const player of players ?? []) {
      names.set(Number(player.id), `${player.first_name} ${player.last_name}`.trim());
    }
  }

  const userIds = Array.from(new Set(rows.map((row) => String(row.user_id ?? "")).filter(Boolean)));
  const accountNames = new Map<string, string>();
  if (userIds.length > 0) {
    const { data: accounts } = await service.from("player_accounts").select("user_id, first_name, last_name").in("user_id", userIds);
    for (const account of accounts ?? []) {
      const name = `${account.first_name ?? ""} ${account.last_name ?? ""}`.trim();
      if (name) accountNames.set(String(account.user_id), name);
    }
  }

  return rows.map((row) => {
    const detail = (row.detail ?? {}) as Record<string, unknown>;
    const when = [detail.date, detail.startTime && detail.endTime ? `${detail.startTime}–${detail.endTime}` : detail.startTime]
      .filter(Boolean)
      .join(" · ");
    const playerName =
      (row.player_id == null ? null : names.get(Number(row.player_id)) ?? null) ??
      (row.user_id ? accountNames.get(String(row.user_id)) ?? null : null);
    return {
      id: Number(row.id),
      action: row.action,
      label: AUDIT_LABELS[row.action] ?? row.action,
      createdAt: row.created_at,
      playerId: row.player_id == null ? null : Number(row.player_id),
      playerName,
      summary: [when, detail.courtName, detail.channel].filter(Boolean).join(" · ") || null,
    };
  });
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
