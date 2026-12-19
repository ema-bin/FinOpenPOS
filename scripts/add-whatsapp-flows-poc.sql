-- WhatsApp Flows — prueba de concepto de consulta de disponibilidad.
-- Correr en el SQL editor de Supabase. Se puede correr más de una vez.
-- No borra datos. El endpoint y el webhook usan service role (salta RLS).
-- No modifica reservas, turnos ni el bot conversacional.

CREATE TABLE IF NOT EXISTS whatsapp_flow_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash TEXT NOT NULL,
  contact_wa_id TEXT NOT NULL,
  club_id BIGINT NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  flow_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'completed', 'expired', 'failed')),
  initial_wa_message_id TEXT,
  outbound_wa_message_id TEXT,
  last_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL,
  completed_at TIMESTAMPTZ,
  CONSTRAINT whatsapp_flow_sessions_token_hash_key UNIQUE (token_hash)
);

CREATE INDEX IF NOT EXISTS idx_whatsapp_flow_sessions_outbound
  ON whatsapp_flow_sessions (outbound_wa_message_id);

CREATE INDEX IF NOT EXISTS idx_whatsapp_flow_sessions_contact
  ON whatsapp_flow_sessions (contact_wa_id, created_at DESC);

CREATE TABLE IF NOT EXISTS whatsapp_flow_metrics (
  id BIGSERIAL PRIMARY KEY,
  session_id UUID REFERENCES whatsapp_flow_sessions(id) ON DELETE SET NULL,
  correlation_id TEXT,
  kind TEXT NOT NULL,
  event_name TEXT NOT NULL,
  wa_message_id TEXT,
  date_queried DATE,
  slots_returned INTEGER,
  billable BOOLEAN,
  pricing_category TEXT,
  pricing_type TEXT,
  duration_ms JSONB,
  detail JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_whatsapp_flow_metrics_session
  ON whatsapp_flow_metrics (session_id, created_at);

CREATE INDEX IF NOT EXISTS idx_whatsapp_flow_metrics_kind
  ON whatsapp_flow_metrics (kind, created_at DESC);

ALTER TABLE whatsapp_flow_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE whatsapp_flow_metrics ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE whatsapp_flow_sessions FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE whatsapp_flow_metrics FROM PUBLIC, anon, authenticated;
