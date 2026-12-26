-- Cuentas de jugadores y vinculación con fichas existentes.
-- Correr en el SQL editor de Supabase. Se puede correr más de una vez.
-- Aditivo: no borra Players, no cambia IDs, no crea fichas nuevas.
-- No ejecutar cambios masivos de teléfonos acá: el backfill va aparte y en seco.

ALTER TABLE players ADD COLUMN IF NOT EXISTS phone_e164 TEXT;
ALTER TABLE players ADD COLUMN IF NOT EXISTS phone_norm_status TEXT;

CREATE INDEX IF NOT EXISTS idx_players_club_phone_e164
  ON players (club_id, phone_e164)
  WHERE phone_e164 IS NOT NULL;

CREATE TABLE IF NOT EXISTS player_accounts (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  first_name TEXT,
  last_name TEXT,
  email TEXT,
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  auth_provider TEXT,
  provider_subject TEXT,
  avatar_url TEXT,
  phone_e164 TEXT,
  phone_verified_at TIMESTAMPTZ,
  city TEXT,
  province TEXT,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'SUSPENDED', 'DISABLED')),
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_player_accounts_provider
  ON player_accounts (auth_provider, provider_subject)
  WHERE auth_provider IS NOT NULL AND provider_subject IS NOT NULL;

CREATE TABLE IF NOT EXISTS club_player_account_settings (
  club_id BIGINT PRIMARY KEY REFERENCES clubs(id) ON DELETE CASCADE,
  accounts_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  link_requests_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  invitations_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  qr_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  whatsapp_otp_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  invitation_ttl_hours INTEGER NOT NULL DEFAULT 168,
  qr_ttl_seconds INTEGER NOT NULL DEFAULT 300,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS player_account_links (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  player_id BIGINT NOT NULL REFERENCES players(id) ON DELETE RESTRICT,
  club_id BIGINT NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('ACTIVE', 'REVOKED', 'SUSPENDED')),
  method TEXT NOT NULL CHECK (method IN ('SELF_SERVICE', 'ADMIN_INVITATION', 'IN_PERSON_QR', 'ADMIN_MANUAL')),
  linked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  approved_by UUID,
  revoked_at TIMESTAMPTZ,
  revoked_by UUID,
  revoke_reason TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_player_account_links_active_player
  ON player_account_links (player_id)
  WHERE status = 'ACTIVE';

CREATE UNIQUE INDEX IF NOT EXISTS idx_player_account_links_active_user_club
  ON player_account_links (user_id, club_id)
  WHERE status = 'ACTIVE';

CREATE INDEX IF NOT EXISTS idx_player_account_links_user
  ON player_account_links (user_id, status);

CREATE TABLE IF NOT EXISTS player_link_requests (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  club_id BIGINT NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  candidate_player_id BIGINT REFERENCES players(id) ON DELETE SET NULL,
  method TEXT NOT NULL CHECK (method IN ('SELF_SERVICE', 'ADMIN_INVITATION', 'IN_PERSON_QR', 'ADMIN_MANUAL')),
  status TEXT NOT NULL CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED', 'EXPIRED')),
  declared_first_name TEXT,
  declared_last_name TEXT,
  declared_phone_e164 TEXT,
  phone_verified BOOLEAN NOT NULL DEFAULT FALSE,
  match_case TEXT,
  match_confidence TEXT,
  invitation_id BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ,
  resolved_by UUID,
  resolution_reason TEXT,
  public_message TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_player_link_requests_pending_user_club
  ON player_link_requests (user_id, club_id)
  WHERE status = 'PENDING';

CREATE INDEX IF NOT EXISTS idx_player_link_requests_club_status
  ON player_link_requests (club_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS player_link_invitations (
  id BIGSERIAL PRIMARY KEY,
  club_id BIGINT NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  player_id BIGINT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  created_by UUID NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('INVITATION_LINK', 'IN_PERSON_QR')),
  token_hash TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  used_by UUID,
  status TEXT NOT NULL CHECK (status IN ('ACTIVE', 'SCANNED', 'USED', 'REVOKED', 'EXPIRED')),
  revoked_at TIMESTAMPTZ,
  scanned_by UUID,
  scanned_at TIMESTAMPTZ,
  confirm_until TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_player_link_invitations_player
  ON player_link_invitations (player_id, status);

CREATE TABLE IF NOT EXISTS player_phone_otp_challenges (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  phone_e164 TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ip_hash TEXT
);

CREATE INDEX IF NOT EXISTS idx_player_phone_otp_user_created
  ON player_phone_otp_challenges (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS player_account_audit (
  id BIGSERIAL PRIMARY KEY,
  actor_id UUID,
  club_id BIGINT REFERENCES clubs(id),
  user_id UUID,
  player_id BIGINT,
  action TEXT NOT NULL,
  detail JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_player_account_audit_club
  ON player_account_audit (club_id, created_at DESC);

ALTER TABLE player_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE club_player_account_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE player_account_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE player_link_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE player_link_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE player_phone_otp_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE player_account_audit ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE player_accounts FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE club_player_account_settings FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE player_account_links FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE player_link_requests FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE player_link_invitations FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE player_phone_otp_challenges FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE player_account_audit FROM PUBLIC, anon, authenticated;

GRANT ALL ON TABLE player_accounts TO service_role;
GRANT ALL ON TABLE club_player_account_settings TO service_role;
GRANT ALL ON TABLE player_account_links TO service_role;
GRANT ALL ON TABLE player_link_requests TO service_role;
GRANT ALL ON TABLE player_link_invitations TO service_role;
GRANT ALL ON TABLE player_phone_otp_challenges TO service_role;
GRANT ALL ON TABLE player_account_audit TO service_role;

GRANT USAGE, SELECT ON SEQUENCE player_account_links_id_seq TO service_role;
GRANT USAGE, SELECT ON SEQUENCE player_link_requests_id_seq TO service_role;
GRANT USAGE, SELECT ON SEQUENCE player_link_invitations_id_seq TO service_role;
GRANT USAGE, SELECT ON SEQUENCE player_account_audit_id_seq TO service_role;
