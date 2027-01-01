-- Suscripciones Web Push de la cuenta global del jugador.
-- Correr en el SQL editor de Supabase. Se puede correr más de una vez.
-- Requiere que ya exista player_accounts (scripts/add-player-accounts.sql).
-- Aditivo: no modifica player_accounts ni la vinculación con complejos.

CREATE TABLE IF NOT EXISTS player_push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  player_account_id UUID NOT NULL REFERENCES player_accounts(user_id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'REVOKED', 'EXPIRED')),
  platform TEXT,
  device_label TEXT,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_successful_send_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_player_push_subscriptions_endpoint
  ON player_push_subscriptions (endpoint);

CREATE INDEX IF NOT EXISTS idx_player_push_subscriptions_account_status
  ON player_push_subscriptions (player_account_id, status);

CREATE TABLE IF NOT EXISTS player_push_deliveries (
  id BIGSERIAL PRIMARY KEY,
  subscription_id UUID REFERENCES player_push_subscriptions(id) ON DELETE SET NULL,
  player_account_id UUID NOT NULL REFERENCES player_accounts(user_id) ON DELETE CASCADE,
  notification_type TEXT NOT NULL,
  notification_id TEXT,
  status TEXT NOT NULL CHECK (status IN ('PENDING', 'ACCEPTED', 'TRANSIENT_ERROR', 'PERMANENT_ERROR', 'INVALID_SUBSCRIPTION')),
  http_status INTEGER,
  error_code TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_player_push_deliveries_account
  ON player_push_deliveries (player_account_id, created_at DESC);

ALTER TABLE player_push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE player_push_deliveries ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE player_push_subscriptions FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE player_push_deliveries FROM PUBLIC, anon, authenticated;

GRANT ALL ON TABLE player_push_subscriptions TO service_role;
GRANT ALL ON TABLE player_push_deliveries TO service_role;
GRANT USAGE, SELECT ON SEQUENCE player_push_deliveries_id_seq TO service_role;
