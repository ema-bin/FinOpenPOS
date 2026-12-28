import { createServiceClient } from "@/lib/supabase/service";
import { recordPlayerAccountAudit } from "./audit";
import { loadClubAccountContext, loadClubAccountContextById } from "./club-settings";
import { matchPlayersForLink, type MatchPlayer } from "./matching";
import { normalizePhone } from "./phones";
import { PlayerAccountError, type LinkMethod, type PlayerLinkRecord, type PlayerLinkRequestRecord } from "./types";

function pickCategoryName(value: unknown): string | null {
  if (value == null) return null;
  if (Array.isArray(value)) return (value[0] as { name?: string } | undefined)?.name ?? null;
  return (value as { name?: string }).name ?? null;
}

export type LinkCandidatePreview = {
  playerId: number;
  firstName: string;
  lastName: string;
  category: string | null;
  femaleCategory: string | null;
  phoneLabel: string | null;
};

function phoneConfirmationLabel(player: MatchPlayer): string | null {
  const normalized = normalizePhone(player.phoneE164 || player.phone);
  const digits = (normalized.e164 ?? player.phoneE164 ?? player.phone ?? "").replace(/\D/g, "");
  if (!digits) return null;
  const national = digits.startsWith("549") ? digits.slice(3) : digits.startsWith("54") ? digits.slice(2) : digits;
  if (national.length >= 10) return `${national.slice(0, 4)} •••• ${national.slice(-4)}`;
  return `•••• ${digits.slice(-4)}`;
}

function toLinkCandidatePreview(player: MatchPlayer): LinkCandidatePreview {
  return {
    playerId: player.id,
    firstName: player.firstName,
    lastName: player.lastName,
    category: player.category,
    femaleCategory: player.femaleCategory,
    phoneLabel: phoneConfirmationLabel(player),
  };
}

async function loadClubPlayers(clubId: number): Promise<MatchPlayer[]> {
  const service = createServiceClient();
  const { data: players, error } = await service
    .from("players")
    .select("id, club_id, first_name, last_name, phone, phone_e164, status, category:categories!category_id(name), female_category:categories!female_category_id(name)")
    .eq("club_id", clubId);
  if (error) throw new PlayerAccountError("No pudimos revisar las fichas.", 500, "players_read_failed");
  const { data: links } = await service
    .from("player_account_links")
    .select("player_id, user_id")
    .eq("club_id", clubId)
    .eq("status", "ACTIVE");
  const active = new Map((links ?? []).map((row) => [Number(row.player_id), String(row.user_id)]));
  return (players ?? []).map((player) => ({
    id: Number(player.id),
    clubId: Number(player.club_id),
    firstName: player.first_name,
    lastName: player.last_name,
    phone: player.phone,
    phoneE164: player.phone_e164,
    category: pickCategoryName(player.category),
    femaleCategory: pickCategoryName(player.female_category),
    status: player.status,
    activeLinkUserId: active.get(Number(player.id)) ?? null,
  }));
}

export async function getActiveLink(userId: string, clubId: number): Promise<PlayerLinkRecord | null> {
  const service = createServiceClient();
  const { data, error } = await service
    .from("player_account_links")
    .select("*")
    .eq("user_id", userId)
    .eq("club_id", clubId)
    .eq("status", "ACTIVE")
    .maybeSingle();
  if (error) throw new PlayerAccountError("No pudimos leer tu vinculación.", 500, "link_read_failed");
  return (data as PlayerLinkRecord | null) ?? null;
}

export async function getPendingRequest(userId: string, clubId: number): Promise<PlayerLinkRequestRecord | null> {
  const service = createServiceClient();
  const { data, error } = await service
    .from("player_link_requests")
    .select("*")
    .eq("user_id", userId)
    .eq("club_id", clubId)
    .eq("status", "PENDING")
    .maybeSingle();
  if (error) throw new PlayerAccountError("No pudimos leer tu solicitud.", 500, "request_read_failed");
  return (data as PlayerLinkRequestRecord | null) ?? null;
}

export async function createSelfServiceRequest(input: {
  userId: string;
  slug: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  phoneVerified: boolean;
  emailVerified?: boolean;
  allowAutoLink?: boolean;
}) {
  const club = await loadClubAccountContext(input.slug);
  if (!club.flags.linkRequests) throw new PlayerAccountError("Este complejo todavía no acepta vinculaciones.", 403, "feature_disabled");
  if (await getActiveLink(input.userId, club.clubId)) {
    throw new PlayerAccountError("Ya estás vinculado a este complejo.", 409, "already_linked");
  }
  if (await getPendingRequest(input.userId, club.clubId)) {
    throw new PlayerAccountError("Ya tenés una solicitud en revisión.", 409, "duplicate_request");
  }

  const phone = normalizePhone(input.phone);
  const players = await loadClubPlayers(club.clubId);
  const match = matchPlayersForLink({
    clubId: club.clubId,
    firstName: input.firstName,
    lastName: input.lastName,
    phone: phone.e164,
    phoneVerified: input.phoneVerified,
    emailVerified: input.emailVerified,
    allowAutoLink: input.allowAutoLink,
    players,
  });

  if (match.confirmPlayerId != null) {
    const candidate = players.find((player) => player.id === match.confirmPlayerId);
    if (candidate) {
      return {
        link: null,
        request: null,
        status: "CONFIRM_REQUIRED" as const,
        publicMessage: "Encontramos una ficha. Confirmá si sos vos.",
        candidate: toLinkCandidatePreview(candidate),
      };
    }
  }

  const service = createServiceClient();
  const { data, error } = await service
    .from("player_link_requests")
    .insert({
      user_id: input.userId,
      club_id: club.clubId,
      candidate_player_id: match.candidateIds.length === 1 ? match.candidateIds[0] : null,
      method: "SELF_SERVICE",
      status: "PENDING",
      declared_first_name: input.firstName.trim(),
      declared_last_name: input.lastName.trim(),
      declared_phone_e164: phone.e164,
      phone_verified: Boolean(input.phoneVerified && phone.e164),
      match_case: match.case,
      match_confidence: match.confidence,
      public_message: match.publicMessage,
    })
    .select("*")
    .single();
  if (error) {
    if (error.code === "23505") throw new PlayerAccountError("Ya tenés una solicitud en revisión.", 409, "duplicate_request");
    throw new PlayerAccountError("No pudimos crear la solicitud.", 500, "request_create_failed");
  }
  await recordPlayerAccountAudit({
    actorId: input.userId,
    clubId: club.clubId,
    userId: input.userId,
    action: "link_request_created",
    detail: { method: "SELF_SERVICE", matchCase: match.case },
  });
  return { link: null, request: data as PlayerLinkRequestRecord, status: "PENDING" as const, publicMessage: match.publicMessage, candidate: null };
}

export async function confirmSelfServiceLink(input: {
  userId: string;
  slug: string;
  playerId: number;
  firstName: string;
  lastName: string;
  phone: string | null;
  phoneVerified: boolean;
  emailVerified?: boolean;
  allowAutoLink?: boolean;
}) {
  const club = await loadClubAccountContext(input.slug);
  if (!club.flags.linkRequests) throw new PlayerAccountError("Este complejo todavía no acepta vinculaciones.", 403, "feature_disabled");
  if (await getActiveLink(input.userId, club.clubId)) {
    throw new PlayerAccountError("Ya estás vinculado a este complejo.", 409, "already_linked");
  }
  if (await getPendingRequest(input.userId, club.clubId)) {
    throw new PlayerAccountError("Ya tenés una solicitud en revisión.", 409, "duplicate_request");
  }

  const phone = normalizePhone(input.phone);
  const match = matchPlayersForLink({
    clubId: club.clubId,
    firstName: input.firstName,
    lastName: input.lastName,
    phone: phone.e164,
    phoneVerified: input.phoneVerified,
    emailVerified: input.emailVerified,
    allowAutoLink: input.allowAutoLink,
    players: await loadClubPlayers(club.clubId),
  });
  if (match.confirmPlayerId !== input.playerId) {
    throw new PlayerAccountError("Esa ficha ya no está disponible para vincular.", 409, "link_candidate_unavailable");
  }

  const link = await activateLink({
    userId: input.userId,
    playerId: input.playerId,
    clubId: club.clubId,
    method: "SELF_SERVICE",
    detail: { matchCase: match.case, auto: true, confirmed: true },
  });
  return { link, status: "LINKED" as const, publicMessage: "Tu ficha quedó vinculada." };
}

export async function activateLink(input: {
  userId: string;
  playerId: number;
  clubId: number;
  method: LinkMethod;
  approvedBy?: string | null;
  detail?: Record<string, unknown>;
}) {
  const service = createServiceClient();
  const { data: player } = await service
    .from("players")
    .select("id, club_id, status")
    .eq("id", input.playerId)
    .maybeSingle();
  if (!player || Number(player.club_id) !== input.clubId) {
    throw new PlayerAccountError("Esa ficha no pertenece a este complejo.", 409, "player_club_mismatch");
  }
  if (player.status === "inactive") {
    throw new PlayerAccountError("Esa ficha no está disponible.", 409, "player_inactive");
  }

  const existingUser = await getActiveLink(input.userId, input.clubId);
  if (existingUser) throw new PlayerAccountError("Ya tenés una ficha vinculada en este complejo.", 409, "user_already_linked");

  const { data: playerLink } = await service
    .from("player_account_links")
    .select("id, user_id")
    .eq("player_id", input.playerId)
    .eq("status", "ACTIVE")
    .maybeSingle();
  if (playerLink) throw new PlayerAccountError("Esa ficha ya está vinculada a otra cuenta.", 409, "player_already_linked");

  const { data, error } = await service
    .from("player_account_links")
    .insert({
      user_id: input.userId,
      player_id: input.playerId,
      club_id: input.clubId,
      status: "ACTIVE",
      method: input.method,
      approved_by: input.approvedBy ?? null,
    })
    .select("*")
    .single();
  if (error) {
    if (error.code === "23505") throw new PlayerAccountError("No se pudo vincular porque ya existe otra vinculación activa.", 409, "link_conflict");
    throw new PlayerAccountError("No pudimos crear la vinculación.", 500, "link_create_failed");
  }
  await recordPlayerAccountAudit({
    actorId: input.approvedBy ?? input.userId,
    clubId: input.clubId,
    userId: input.userId,
    playerId: input.playerId,
    action: "link_activated",
    detail: { method: input.method, ...(input.detail ?? {}) },
  });
  return data as PlayerLinkRecord;
}

export async function approveLinkRequest(input: {
  requestId: number;
  clubId: number;
  adminId: string;
  playerId: number;
}) {
  const service = createServiceClient();
  const { data: request } = await service.from("player_link_requests").select("*").eq("id", input.requestId).maybeSingle();
  if (!request || Number(request.club_id) !== input.clubId) {
    throw new PlayerAccountError("No encontramos esa solicitud.", 404, "request_not_found");
  }
  if (request.status !== "PENDING") throw new PlayerAccountError("Esa solicitud ya fue resuelta.", 409, "request_resolved");

  const link = await activateLink({
    userId: request.user_id,
    playerId: input.playerId,
    clubId: input.clubId,
    method: request.method,
    approvedBy: input.adminId,
  });

  await service
    .from("player_link_requests")
    .update({
      status: "APPROVED",
      candidate_player_id: input.playerId,
      resolved_at: new Date().toISOString(),
      resolved_by: input.adminId,
    })
    .eq("id", input.requestId)
    .eq("status", "PENDING");

  return link;
}

export async function cancelOwnRequest(userId: string, requestId: number) {
  const service = createServiceClient();
  const { data: request } = await service.from("player_link_requests").select("*").eq("id", requestId).maybeSingle();
  if (!request || request.user_id !== userId) throw new PlayerAccountError("No encontramos esa solicitud.", 404, "request_not_found");
  if (request.status !== "PENDING") throw new PlayerAccountError("Esa solicitud ya fue resuelta.", 409, "request_resolved");
  const { error } = await service
    .from("player_link_requests")
    .update({
      status: "CANCELLED",
      resolved_at: new Date().toISOString(),
      public_message: "Cancelaste la solicitud.",
    })
    .eq("id", requestId)
    .eq("user_id", userId)
    .eq("status", "PENDING");
  if (error) throw new PlayerAccountError("No pudimos cancelar la solicitud.", 500, "request_cancel_failed");
  await recordPlayerAccountAudit({
    actorId: userId,
    clubId: Number(request.club_id),
    userId,
    playerId: request.candidate_player_id == null ? null : Number(request.candidate_player_id),
    action: "link_request_cancelled",
    detail: { requestId },
  });
}

export async function resolveLinkRequest(input: {
  requestId: number;
  clubId: number;
  adminId: string;
  status: "REJECTED" | "CANCELLED";
  reason: string;
  publicMessage?: string;
}) {
  const service = createServiceClient();
  const { data: request } = await service.from("player_link_requests").select("*").eq("id", input.requestId).maybeSingle();
  if (!request || Number(request.club_id) !== input.clubId) {
    throw new PlayerAccountError("No encontramos esa solicitud.", 404, "request_not_found");
  }
  if (request.status !== "PENDING") throw new PlayerAccountError("Esa solicitud ya fue resuelta.", 409, "request_resolved");
  const { error } = await service
    .from("player_link_requests")
    .update({
      status: input.status,
      resolved_at: new Date().toISOString(),
      resolved_by: input.adminId,
      resolution_reason: input.reason,
      public_message: input.publicMessage ?? "El complejo no pudo confirmar la vinculación.",
    })
    .eq("id", input.requestId);
  if (error) throw new PlayerAccountError("No pudimos actualizar la solicitud.", 500, "request_update_failed");
  await recordPlayerAccountAudit({
    actorId: input.adminId,
    clubId: input.clubId,
    userId: request.user_id,
    action: input.status === "REJECTED" ? "link_request_rejected" : "link_request_cancelled",
  });
}

export async function revokeLink(input: {
  linkId: number;
  clubId: number;
  adminId: string;
  reason: string;
  suspend?: boolean;
}) {
  if (!input.reason.trim()) throw new PlayerAccountError("Indicá un motivo.", 400, "reason_required");
  const service = createServiceClient();
  const { data: link } = await service.from("player_account_links").select("*").eq("id", input.linkId).maybeSingle();
  if (!link || Number(link.club_id) !== input.clubId) throw new PlayerAccountError("No encontramos esa vinculación.", 404, "link_not_found");
  if (link.status !== "ACTIVE" && link.status !== "SUSPENDED") {
    throw new PlayerAccountError("Esa vinculación ya no está activa.", 409, "link_inactive");
  }
  const { error } = await service
    .from("player_account_links")
    .update({
      status: input.suspend ? "SUSPENDED" : "REVOKED",
      revoked_at: new Date().toISOString(),
      revoked_by: input.adminId,
      revoke_reason: input.reason.trim(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", input.linkId);
  if (error) throw new PlayerAccountError("No pudimos actualizar la vinculación.", 500, "link_update_failed");
  await recordPlayerAccountAudit({
    actorId: input.adminId,
    clubId: input.clubId,
    userId: link.user_id,
    playerId: link.player_id,
    action: input.suspend ? "link_suspended" : "link_revoked",
    detail: { reason: input.reason.trim() },
  });
}

export async function listClubLinkRequests(clubId: number) {
  const service = createServiceClient();
  const { data, error } = await service
    .from("player_link_requests")
    .select("*")
    .eq("club_id", clubId)
    .order("created_at", { ascending: false });
  if (error) throw new PlayerAccountError("No pudimos leer las solicitudes.", 500, "request_list_failed");
  return (data ?? []) as PlayerLinkRequestRecord[];
}

export async function listClubLinkStatuses(clubId: number) {
  const service = createServiceClient();
  const [{ data: links }, { data: requests }, { data: invitations }] = await Promise.all([
    service.from("player_account_links").select("id, player_id, user_id, status, method, linked_at").eq("club_id", clubId),
    service.from("player_link_requests").select("id, candidate_player_id, status").eq("club_id", clubId).eq("status", "PENDING"),
    service.from("player_link_invitations").select("id, player_id, status, kind, expires_at").eq("club_id", clubId).in("status", ["ACTIVE", "SCANNED"]),
  ]);
  return { links: links ?? [], requests: requests ?? [], invitations: invitations ?? [] };
}

export { loadClubPlayers, loadClubAccountContextById };
