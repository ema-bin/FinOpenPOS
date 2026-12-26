export type LinkMethod = "SELF_SERVICE" | "ADMIN_INVITATION" | "IN_PERSON_QR" | "ADMIN_MANUAL";
export type LinkStatus = "ACTIVE" | "REVOKED" | "SUSPENDED";
export type RequestStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED" | "EXPIRED";
export type InvitationKind = "INVITATION_LINK" | "IN_PERSON_QR";
export type InvitationStatus = "ACTIVE" | "SCANNED" | "USED" | "REVOKED" | "EXPIRED";

export type PlayerAccountRecord = {
  user_id: string;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  email_verified: boolean;
  auth_provider: string | null;
  provider_subject: string | null;
  avatar_url: string | null;
  phone_e164: string | null;
  phone_verified_at: string | null;
  city: string | null;
  province: string | null;
  status: "ACTIVE" | "SUSPENDED" | "DISABLED";
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
};

export type PlayerLinkRecord = {
  id: number;
  user_id: string;
  player_id: number;
  club_id: number;
  status: LinkStatus;
  method: LinkMethod;
  linked_at: string;
  approved_by: string | null;
  revoked_at: string | null;
  revoked_by: string | null;
  revoke_reason: string | null;
};

export type PlayerLinkRequestRecord = {
  id: number;
  user_id: string;
  club_id: number;
  candidate_player_id: number | null;
  method: LinkMethod;
  status: RequestStatus;
  declared_first_name: string | null;
  declared_last_name: string | null;
  declared_phone_e164: string | null;
  phone_verified: boolean;
  match_case: string | null;
  match_confidence: string | null;
  invitation_id: number | null;
  created_at: string;
  resolved_at: string | null;
  resolved_by: string | null;
  resolution_reason: string | null;
  public_message: string | null;
};

export type PlayerLinkInvitationRecord = {
  id: number;
  club_id: number;
  player_id: number;
  created_by: string;
  kind: InvitationKind;
  token_hash: string;
  created_at: string;
  expires_at: string;
  used_at: string | null;
  used_by: string | null;
  status: InvitationStatus;
  revoked_at: string | null;
  scanned_by: string | null;
  scanned_at: string | null;
  confirm_until: string | null;
};

export class PlayerAccountError extends Error {
  constructor(
    message: string,
    readonly status = 400,
    readonly code = "player_account_error"
  ) {
    super(message);
    this.name = "PlayerAccountError";
  }
}
