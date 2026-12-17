-- WhatsApp Cloud API — etapa 1 (infra de comunicación).
-- Correr en el SQL editor de Supabase. Se puede correr más de una vez.
-- No borra datos. El webhook usa service role (salta RLS).

-- Asociación Phone Number ID (Meta) ↔ club. Un phone_number_id es único a nivel plataforma.
CREATE TABLE IF NOT EXISTS club_whatsapp_accounts (
  id BIGSERIAL PRIMARY KEY,
  club_id BIGINT NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  phone_number_id TEXT NOT NULL,
  waba_id TEXT,
  display_phone_number TEXT,
  -- Referencia segura a credenciales: 'env:WHATSAPP_TEST_ACCESS_TOKEN' solo con is_test_mode,
  -- 'env:WHATSAPP_ACCESS_TOKEN' solo sin is_test_mode.
  access_token_ref TEXT,
  status TEXT NOT NULL DEFAULT 'disabled'
    CHECK (status IN ('disabled', 'enabled')),
  is_test_mode BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT club_whatsapp_accounts_phone_number_id_key UNIQUE (phone_number_id)
);

CREATE INDEX IF NOT EXISTS idx_club_whatsapp_accounts_club_id
  ON club_whatsapp_accounts(club_id);

-- Eventos del webhook / envíos. Idempotencia de inbound por wa_message_id.
CREATE TABLE IF NOT EXISTS whatsapp_cloud_events (
  id BIGSERIAL PRIMARY KEY,
  club_id BIGINT REFERENCES clubs(id) ON DELETE SET NULL,
  phone_number_id TEXT,
  wa_message_id TEXT,
  direction TEXT NOT NULL
    CHECK (direction IN ('inbound', 'outbound', 'status')),
  event_type TEXT NOT NULL,
  peer_wa_id TEXT,
  processing_status TEXT NOT NULL
    CHECK (processing_status IN (
      'accepted',
      'skipped',
      'processed',
      'failed',
      'duplicate'
    )),
  result_code TEXT,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_whatsapp_cloud_events_inbound_msgid
  ON whatsapp_cloud_events (wa_message_id)
  WHERE direction = 'inbound' AND wa_message_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_whatsapp_cloud_events_club_created
  ON whatsapp_cloud_events (club_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_whatsapp_cloud_events_phone_created
  ON whatsapp_cloud_events (phone_number_id, created_at DESC);

ALTER TABLE club_whatsapp_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE whatsapp_cloud_events ENABLE ROW LEVEL SECURITY;

-- Requiere scripts/add-club-rls.sql (función can_access_club).
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'can_access_club'
  ) THEN
    EXECUTE 'DROP POLICY IF EXISTS club_isolation ON club_whatsapp_accounts';
    EXECUTE $policy$
      CREATE POLICY club_isolation ON club_whatsapp_accounts
        FOR ALL TO authenticated
        USING (public.can_access_club(club_id))
        WITH CHECK (public.can_access_club(club_id))
    $policy$;
    EXECUTE 'DROP POLICY IF EXISTS club_isolation ON whatsapp_cloud_events';
    EXECUTE $policy$
      CREATE POLICY club_isolation ON whatsapp_cloud_events
        FOR ALL TO authenticated
        USING (club_id IS NULL OR public.can_access_club(club_id))
        WITH CHECK (club_id IS NULL OR public.can_access_club(club_id))
    $policy$;
  END IF;
END $$;

-- Asociación de prueba (editar club_id antes de insertar):
-- INSERT INTO club_whatsapp_accounts (
--   club_id, phone_number_id, waba_id, display_phone_number,
--   access_token_ref, status, is_test_mode
-- ) VALUES (
--   1,
--   '1521276641064474',
--   '1473701637577621',
--   '15556374804',
--   'env:WHATSAPP_TEST_ACCESS_TOKEN',
--   'enabled',
--   TRUE
-- )
-- ON CONFLICT (phone_number_id) DO UPDATE SET
--   club_id = EXCLUDED.club_id,
--   waba_id = EXCLUDED.waba_id,
--   display_phone_number = EXCLUDED.display_phone_number,
--   access_token_ref = EXCLUDED.access_token_ref,
--   status = EXCLUDED.status,
--   is_test_mode = EXCLUDED.is_test_mode,
--   updated_at = now();
