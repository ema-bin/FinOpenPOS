import { originFor, playerOriginFrom } from "@/lib/hosts/config";
import { createServiceClient } from "@/lib/supabase/service";
import { recordPlayerAccountAudit } from "./audit";
import { loadClubAccountContextById } from "./club-settings";
import { invitationTtlHours, qrTtlSeconds } from "./flags";
import { activateLink, getActiveLink } from "./links";
import { namesCompatible } from "./names";
import { phonesMatch } from "./phones";
import { generateOpaqueToken, hashToken } from "./tokens";
import { PlayerAccountError, type InvitationKind, type PlayerLinkInvitationRecord } from "./types";

function publicSiteUrl() {
  return playerOriginFrom(process.env.NEXT_PUBLIC_SITE_URL || process.env.SITE_URL) || originFor("player");
}

export function invitationPublicUrl(token: string, kind: InvitationKind) {
  return kind === "IN_PERSON_QR" ? `${publicSiteUrl()}/vincular/qr/${token}` : `${publicSiteUrl()}/vincular/${token}`;
}

async function loadInvitationByToken(token: string): Promise<PlayerLinkInvitationRecord | null> {
  const service = createServiceClient();
  const { data } = await service.from("player_link_invitations").select("*").eq("token_hash", hashToken(token)).maybeSingle();
  return (data as PlayerLinkInvitationRecord | null) ?? null;
}

function invitationState(invitation: PlayerLinkInvitationRecord): PlayerLinkInvitationRecord {
  if (invitation.status === "ACTIVE" && new Date(invitation.expires_at).getTime() < Date.now()) {
    return { ...invitation, status: "EXPIRED" };
  }
  return invitation;
}

export async function createInvitation(input: {
  clubId: number;
  playerId: number;
  adminId: string;
  kind: InvitationKind;
}) {
  const club = await loadClubAccountContextById(input.clubId);
  if (input.kind === "INVITATION_LINK" && !club.flags.invitations) {
    throw new PlayerAccountError("Las invitaciones no están habilitadas en este complejo.", 403, "feature_disabled");
  }
  if (input.kind === "IN_PERSON_QR" && !club.flags.qr) {
    throw new PlayerAccountError("La vinculación por QR no está habilitada en este complejo.", 403, "feature_disabled");
  }

  const service = createServiceClient();
  const { data: player } = await service.from("players").select("id, club_id, status, first_name, last_name").eq("id", input.playerId).maybeSingle();
  if (!player || Number(player.club_id) !== input.clubId) throw new PlayerAccountError("No encontramos esa ficha.", 404, "player_not_found");
  if (player.status === "inactive") throw new PlayerAccountError("Esa ficha no está disponible.", 409, "player_inactive");

  await service
    .from("player_link_invitations")
    .update({ status: "REVOKED", revoked_at: new Date().toISOString() })
    .eq("player_id", input.playerId)
    .eq("kind", input.kind)
    .in("status", ["ACTIVE", "SCANNED"]);

  const token = generateOpaqueToken(24);
  const ttlMs = input.kind === "IN_PERSON_QR" ? qrTtlSeconds(club.settings) * 1000 : invitationTtlHours(club.settings) * 3600_000;
  const { data, error } = await service
    .from("player_link_invitations")
    .insert({
      club_id: input.clubId,
      player_id: input.playerId,
      created_by: input.adminId,
      kind: input.kind,
      token_hash: hashToken(token),
      expires_at: new Date(Date.now() + ttlMs).toISOString(),
      status: "ACTIVE",
    })
    .select("*")
    .single();
  if (error) throw new PlayerAccountError("No pudimos crear la invitación.", 500, "invitation_create_failed");
  await recordPlayerAccountAudit({
    actorId: input.adminId,
    clubId: input.clubId,
    playerId: input.playerId,
    action: input.kind === "IN_PERSON_QR" ? "qr_created" : "invitation_created",
  });
  return {
    invitation: data as PlayerLinkInvitationRecord,
    token,
    url: invitationPublicUrl(token, input.kind),
    playerName: `${player.first_name} ${player.last_name}`.trim(),
    clubName: club.name,
    expiresAt: data.expires_at as string,
  };
}

export async function previewInvitation(token: string) {
  const invitation = await loadInvitationByToken(token);
  if (!invitation) throw new PlayerAccountError("Ese enlace no es válido.", 404, "invitation_invalid");
  const current = invitationState(invitation);
  const club = await loadClubAccountContextById(current.club_id);
  if (!club.flags.accounts) throw new PlayerAccountError("Esta función todavía no está disponible.", 403, "feature_disabled");
  if (current.kind === "INVITATION_LINK" && !club.flags.invitations) {
    throw new PlayerAccountError("Esta función todavía no está disponible.", 403, "feature_disabled");
  }
  if (current.kind === "IN_PERSON_QR" && !club.flags.qr) {
    throw new PlayerAccountError("Esta función todavía no está disponible.", 403, "feature_disabled");
  }
  return {
    status: current.status,
    kind: current.kind,
    clubName: club.name,
    clubSlug: club.slug,
    expiresAt: current.expires_at,
  };
}

export async function acceptInvitation(input: { token: string; userId: string }) {
  const invitation = invitationState((await loadInvitationByToken(input.token)) ?? (() => { throw new PlayerAccountError("Ese enlace no es válido.", 404, "invitation_invalid"); })());
  if (invitation.kind !== "INVITATION_LINK") throw new PlayerAccountError("Ese enlace no es una invitación.", 400, "invitation_kind");
  if (invitation.status === "EXPIRED") throw new PlayerAccountError("La invitación venció.", 410, "invitation_expired");
  if (invitation.status === "REVOKED") throw new PlayerAccountError("La invitación fue anulada.", 410, "invitation_revoked");
  if (invitation.status === "USED") throw new PlayerAccountError("La invitación ya se usó.", 410, "invitation_used");
  if (invitation.status !== "ACTIVE") throw new PlayerAccountError("La invitación no está disponible.", 409, "invitation_unavailable");

  if (await getActiveLink(input.userId, invitation.club_id)) {
    throw new PlayerAccountError("Ya estás vinculado a este complejo.", 409, "already_linked");
  }

  const service = createServiceClient();
  const { data: player } = await service
    .from("players")
    .select("id, first_name, last_name, phone, phone_e164, club_id, status")
    .eq("id", invitation.player_id)
    .maybeSingle();
  if (!player || player.status === "inactive") throw new PlayerAccountError("Esa ficha no está disponible.", 409, "player_inactive");

  const { data: account } = await service.from("player_accounts").select("*").eq("user_id", input.userId).maybeSingle();
  const phoneOk = Boolean(account?.phone_verified_at && phonesMatch(account.phone_e164, player.phone_e164 || player.phone));
  const nameOk = namesCompatible(account?.first_name, account?.last_name, player.first_name, player.last_name);

  if (phoneOk && nameOk) {
    const link = await activateLink({
      userId: input.userId,
      playerId: invitation.player_id,
      clubId: invitation.club_id,
      method: "ADMIN_INVITATION",
    });
    await service
      .from("player_link_invitations")
      .update({ status: "USED", used_at: new Date().toISOString(), used_by: input.userId })
      .eq("id", invitation.id)
      .eq("status", "ACTIVE");
    await recordPlayerAccountAudit({
      actorId: input.userId,
      clubId: invitation.club_id,
      userId: input.userId,
      playerId: invitation.player_id,
      action: "invitation_accepted",
      detail: { result: "linked" },
    });
    return { status: "linked" as const, link };
  }

  const { data: request, error } = await service
    .from("player_link_requests")
    .insert({
      user_id: input.userId,
      club_id: invitation.club_id,
      candidate_player_id: invitation.player_id,
      method: "ADMIN_INVITATION",
      status: "PENDING",
      declared_first_name: account?.first_name ?? null,
      declared_last_name: account?.last_name ?? null,
      declared_phone_e164: account?.phone_e164 ?? null,
      phone_verified: Boolean(account?.phone_verified_at),
      invitation_id: invitation.id,
      public_message: "Recibimos tu solicitud. El complejo la va a revisar.",
    })
    .select("*")
    .single();
  if (error) throw new PlayerAccountError("No pudimos registrar la solicitud.", 500, "request_create_failed");
  await service
    .from("player_link_invitations")
    .update({ status: "USED", used_at: new Date().toISOString(), used_by: input.userId })
    .eq("id", invitation.id)
    .eq("status", "ACTIVE");
  await recordPlayerAccountAudit({
    actorId: input.userId,
    clubId: invitation.club_id,
    userId: input.userId,
    playerId: invitation.player_id,
    action: "invitation_accepted",
    detail: { result: "pending" },
  });
  return { status: "pending" as const, request };
}

export async function scanQr(input: { token: string; userId: string }) {
  const invitation = invitationState((await loadInvitationByToken(input.token)) ?? (() => { throw new PlayerAccountError("Ese código no es válido.", 404, "qr_invalid"); })());
  if (invitation.kind !== "IN_PERSON_QR") throw new PlayerAccountError("Ese código no es un QR de vinculación.", 400, "qr_kind");
  if (invitation.status === "EXPIRED") throw new PlayerAccountError("El código QR venció.", 410, "qr_expired");
  if (invitation.status === "REVOKED") throw new PlayerAccountError("El código QR fue cancelado.", 410, "qr_revoked");
  if (invitation.status === "USED") throw new PlayerAccountError("El código QR ya se usó.", 410, "qr_used");
  if (invitation.status === "SCANNED" && invitation.scanned_by && invitation.scanned_by !== input.userId) {
    throw new PlayerAccountError("Este código ya fue escaneado por otra cuenta.", 409, "qr_taken");
  }
  if (await getActiveLink(input.userId, invitation.club_id)) {
    throw new PlayerAccountError("Ya estás vinculado a este complejo.", 409, "already_linked");
  }

  const service = createServiceClient();
  const confirmUntil = new Date(Date.now() + 10 * 60_000).toISOString();
  const { data, error } = await service
    .from("player_link_invitations")
    .update({
      status: "SCANNED",
      scanned_by: input.userId,
      scanned_at: new Date().toISOString(),
      confirm_until: confirmUntil,
    })
    .eq("id", invitation.id)
    .in("status", ["ACTIVE", "SCANNED"])
    .select("*")
    .maybeSingle();
  if (error || !data) throw new PlayerAccountError("No pudimos registrar el escaneo.", 409, "qr_scan_failed");
  if (data.scanned_by && data.scanned_by !== input.userId) {
    throw new PlayerAccountError("Este código ya fue escaneado por otra cuenta.", 409, "qr_taken");
  }

  const { data: account } = await service.from("player_accounts").select("first_name, last_name, email").eq("user_id", input.userId).maybeSingle();
  const { data: existing } = await service
    .from("player_link_requests")
    .select("id")
    .eq("user_id", input.userId)
    .eq("club_id", invitation.club_id)
    .eq("status", "PENDING")
    .maybeSingle();
  if (!existing) {
    await service.from("player_link_requests").insert({
      user_id: input.userId,
      club_id: invitation.club_id,
      candidate_player_id: invitation.player_id,
      method: "IN_PERSON_QR",
      status: "PENDING",
      declared_first_name: account?.first_name ?? null,
      declared_last_name: account?.last_name ?? null,
      invitation_id: invitation.id,
      public_message: "Esperá a que el encargado confirme la vinculación.",
    });
  }
  await recordPlayerAccountAudit({
    actorId: input.userId,
    clubId: invitation.club_id,
    userId: input.userId,
    playerId: invitation.player_id,
    action: "qr_scanned",
  });
  return { status: "pending_confirmation" as const, clubId: invitation.club_id };
}

export async function confirmQr(input: { invitationId: number; clubId: number; adminId: string }) {
  const service = createServiceClient();
  const { data: invitation } = await service.from("player_link_invitations").select("*").eq("id", input.invitationId).maybeSingle();
  if (!invitation || Number(invitation.club_id) !== input.clubId) throw new PlayerAccountError("No encontramos ese QR.", 404, "qr_not_found");
  if (invitation.status !== "SCANNED" || !invitation.scanned_by) throw new PlayerAccountError("Todavía no hay una cuenta para confirmar.", 409, "qr_not_scanned");
  if (invitation.confirm_until && new Date(invitation.confirm_until).getTime() < Date.now()) {
    throw new PlayerAccountError("Se venció el tiempo para confirmar.", 410, "qr_confirm_expired");
  }
  const link = await activateLink({
    userId: invitation.scanned_by,
    playerId: invitation.player_id,
    clubId: invitation.club_id,
    method: "IN_PERSON_QR",
    approvedBy: input.adminId,
  });
  await service
    .from("player_link_invitations")
    .update({ status: "USED", used_at: new Date().toISOString(), used_by: invitation.scanned_by })
    .eq("id", invitation.id);
  await service
    .from("player_link_requests")
    .update({ status: "APPROVED", resolved_at: new Date().toISOString(), resolved_by: input.adminId })
    .eq("invitation_id", invitation.id)
    .eq("status", "PENDING");
  return link;
}

export async function revokeInvitation(input: { invitationId: number; clubId: number; adminId: string }) {
  const service = createServiceClient();
  const { data: invitation } = await service.from("player_link_invitations").select("*").eq("id", input.invitationId).maybeSingle();
  if (!invitation || Number(invitation.club_id) !== input.clubId) throw new PlayerAccountError("No encontramos esa invitación.", 404, "invitation_not_found");
  await service
    .from("player_link_invitations")
    .update({ status: "REVOKED", revoked_at: new Date().toISOString() })
    .eq("id", invitation.id)
    .in("status", ["ACTIVE", "SCANNED"]);
  await recordPlayerAccountAudit({ actorId: input.adminId, clubId: input.clubId, playerId: invitation.player_id, action: "invitation_revoked" });
}

export async function getQrAdminState(invitationId: number, clubId: number) {
  const service = createServiceClient();
  const { data: invitation } = await service.from("player_link_invitations").select("*").eq("id", invitationId).maybeSingle();
  if (!invitation || Number(invitation.club_id) !== clubId) throw new PlayerAccountError("No encontramos ese QR.", 404, "qr_not_found");
  const current = invitationState(invitation as PlayerLinkInvitationRecord);
  let scannedAccount: { firstName: string | null; lastName: string | null; email: string | null } | null = null;
  if (current.scanned_by) {
    const { data: account } = await service.from("player_accounts").select("first_name, last_name, email").eq("user_id", current.scanned_by).maybeSingle();
    scannedAccount = account
      ? { firstName: account.first_name, lastName: account.last_name, email: account.email }
      : { firstName: null, lastName: null, email: null };
  }
  return { invitation: current, scannedAccount };
}
