-- WhatsApp — etapa 3: disponibilidad, reservas y cancelaciones.
-- Correr en el SQL editor de Supabase después de scripts/add-whatsapp-conversations.sql
-- y de los scripts de reservas. Se puede correr más de una vez.
-- No borra reservas, turnos, jugadores ni pagos.
-- No pisa la configuración de WhatsApp que el complejo ya guardó.
-- Las reservas por WhatsApp quedan apagadas: hay que habilitarlas en cada complejo.

-- ---------------------------------------------------------------------------
-- Configuración de reservas por WhatsApp. Los defaults solo aplican a columnas nuevas.
-- ---------------------------------------------------------------------------
ALTER TABLE club_whatsapp_settings
  ADD COLUMN IF NOT EXISTS admin_whatsapp_phone TEXT,
  ADD COLUMN IF NOT EXISTS availability_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS bookings_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS my_bookings_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS cancellations_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS show_prices BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS min_booking_notice_minutes INTEGER NOT NULL DEFAULT 30,
  ADD COLUMN IF NOT EXISTS min_cancel_notice_minutes INTEGER NOT NULL DEFAULT 720,
  ADD COLUMN IF NOT EXISTS max_future_bookings INTEGER DEFAULT 3,
  ADD COLUMN IF NOT EXISTS allow_new_players BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS whatsapp_courts_mode TEXT NOT NULL DEFAULT 'all';

ALTER TABLE club_whatsapp_settings DROP CONSTRAINT IF EXISTS club_whatsapp_settings_notice_check;
ALTER TABLE club_whatsapp_settings
  ADD CONSTRAINT club_whatsapp_settings_notice_check
  CHECK (
    min_booking_notice_minutes BETWEEN 0 AND 10080
    AND min_cancel_notice_minutes BETWEEN 0 AND 20160
  );

ALTER TABLE club_whatsapp_settings DROP CONSTRAINT IF EXISTS club_whatsapp_settings_max_future_check;
ALTER TABLE club_whatsapp_settings
  ADD CONSTRAINT club_whatsapp_settings_max_future_check
  CHECK (max_future_bookings IS NULL OR max_future_bookings BETWEEN 1 AND 50);

ALTER TABLE club_whatsapp_settings DROP CONSTRAINT IF EXISTS club_whatsapp_settings_courts_mode_check;
ALTER TABLE club_whatsapp_settings
  ADD CONSTRAINT club_whatsapp_settings_courts_mode_check
  CHECK (whatsapp_courts_mode IN ('all', 'selected'));

-- Canchas elegidas cuando el modo es 'selected'. Sin filas y modo 'all' = todas las activas.
CREATE TABLE IF NOT EXISTS club_whatsapp_courts (
  club_id BIGINT NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  court_id BIGINT NOT NULL REFERENCES courts(id) ON DELETE CASCADE,
  PRIMARY KEY (club_id, court_id)
);

ALTER TABLE club_whatsapp_courts ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- Origen de la reserva. reservation_source sigue siendo manual | fixed.
-- Históricos quedan en NULL: no se reescribe el origen.
-- ---------------------------------------------------------------------------
ALTER TABLE court_slots
  ADD COLUMN IF NOT EXISTS reservation_channel TEXT,
  ADD COLUMN IF NOT EXISTS reserved_at TIMESTAMPTZ;

ALTER TABLE court_slots DROP CONSTRAINT IF EXISTS court_slots_reservation_channel_check;
ALTER TABLE court_slots
  ADD CONSTRAINT court_slots_reservation_channel_check
  CHECK (reservation_channel IS NULL OR reservation_channel IN ('admin', 'whatsapp'));

-- Historial de alta y cancelación. Cancelar libera el horario; el turno generado no se borra.
CREATE TABLE IF NOT EXISTS court_reservation_events (
  id BIGSERIAL PRIMARY KEY,
  club_id BIGINT NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  slot_id BIGINT NOT NULL REFERENCES court_slots(id) ON DELETE CASCADE,
  player_id BIGINT REFERENCES players(id) ON DELETE SET NULL,
  action TEXT NOT NULL CHECK (action IN ('reserved', 'cancelled')),
  channel TEXT NOT NULL CHECK (channel IN ('admin', 'whatsapp')),
  slot_date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  court_id BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_court_reservation_events_slot
  ON court_reservation_events (slot_id, created_at DESC);

ALTER TABLE court_reservation_events ENABLE ROW LEVEL SECURITY;

-- La reserva de administración corre como el usuario logueado (SECURITY INVOKER).
-- Sin esta política, el INSERT del historial falla con violación de RLS.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'can_access_club'
  ) THEN
    EXECUTE 'DROP POLICY IF EXISTS club_isolation ON court_reservation_events';
    EXECUTE $policy$
      CREATE POLICY club_isolation ON court_reservation_events
        FOR ALL TO authenticated
        USING (public.can_access_club(club_id))
        WITH CHECK (public.can_access_club(club_id))
    $policy$;
  END IF;
END $$;

GRANT SELECT, INSERT ON TABLE court_reservation_events TO authenticated, service_role;
GRANT USAGE, SELECT ON SEQUENCE court_reservation_events_id_seq TO authenticated, service_role;

-- Una confirmación de WhatsApp se ejecuta una sola vez.
CREATE TABLE IF NOT EXISTS whatsapp_booking_confirmations (
  confirmation_key TEXT PRIMARY KEY,
  contact_id BIGINT NOT NULL REFERENCES whatsapp_contacts(id) ON DELETE CASCADE,
  club_id BIGINT NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  slot_id BIGINT NOT NULL REFERENCES court_slots(id) ON DELETE CASCADE,
  player_id BIGINT REFERENCES players(id) ON DELETE SET NULL,
  status TEXT NOT NULL CHECK (status IN ('confirmed', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE whatsapp_booking_confirmations ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- La reserva de administración sigue igual y además deja origen y fecha.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION reserve_court_slot(p_slot_id bigint, p_player_id bigint)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_slot court_slots%ROWTYPE;
BEGIN
  PERFORM reservation_require_actor();
  IF NOT EXISTS (SELECT 1 FROM players WHERE id = p_player_id) THEN
    RAISE EXCEPTION 'RESERVATION:Elegí un jugador';
  END IF;

  SELECT * INTO v_slot FROM court_slots WHERE id = p_slot_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'RESERVATION:No se encontró el turno';
  END IF;
  IF v_slot.reservation_status = 'reserved' THEN
    RAISE EXCEPTION 'RESERVATION:Ese turno ya está reservado';
  END IF;
  IF court_slot_is_blocked(v_slot.court_id, v_slot.slot_date, v_slot.start_time, v_slot.end_time) THEN
    RAISE EXCEPTION 'RESERVATION:Ese horario está ocupado por una clase o un torneo';
  END IF;

  UPDATE court_slots
  SET reservation_status = 'reserved',
      reserved_player_id = p_player_id,
      reservation_source = 'manual',
      fixed_booking_id = NULL,
      reservation_detached = TRUE,
      reservation_channel = 'admin',
      reserved_at = now()
  WHERE id = p_slot_id;

  INSERT INTO court_reservation_events (
    club_id, slot_id, player_id, action, channel, slot_date, start_time, end_time, court_id
  ) VALUES (
    v_slot.club_id, v_slot.id, p_player_id, 'reserved', 'admin',
    v_slot.slot_date, v_slot.start_time, v_slot.end_time, v_slot.court_id
  );
END;
$$;

CREATE OR REPLACE FUNCTION cancel_court_reservation(p_slot_id bigint)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_slot court_slots%ROWTYPE;
BEGIN
  PERFORM reservation_require_actor();
  SELECT * INTO v_slot FROM court_slots WHERE id = p_slot_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'RESERVATION:No se encontró el turno';
  END IF;
  IF v_slot.reservation_status <> 'reserved' THEN
    RETURN;
  END IF;
  IF reservation_slot_has_record(v_slot) THEN
    RAISE EXCEPTION 'RESERVATION:Ese turno ya tiene juego o pagos y no se puede liberar';
  END IF;

  IF v_slot.fixed_booking_id IS NOT NULL THEN
    INSERT INTO court_fixed_booking_exceptions (fixed_booking_id, slot_date)
    VALUES (v_slot.fixed_booking_id, v_slot.slot_date)
    ON CONFLICT (fixed_booking_id, slot_date) DO NOTHING;
  END IF;

  INSERT INTO court_reservation_events (
    club_id, slot_id, player_id, action, channel, slot_date, start_time, end_time, court_id
  ) VALUES (
    v_slot.club_id, v_slot.id, v_slot.reserved_player_id, 'cancelled', 'admin',
    v_slot.slot_date, v_slot.start_time, v_slot.end_time, v_slot.court_id
  );

  UPDATE court_slots
  SET reservation_status = 'free',
      reserved_player_id = NULL,
      reservation_source = NULL,
      fixed_booking_id = NULL,
      reservation_detached = FALSE,
      reservation_channel = NULL,
      reserved_at = NULL
  WHERE id = p_slot_id;
END;
$$;

-- ---------------------------------------------------------------------------
-- Confirmación de WhatsApp. Solo service role.
-- Marca el horario generado como reservado. No carga jugadores, pagos ni packs.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION whatsapp_confirm_court_reservation(
  p_confirmation_key text,
  p_contact_id bigint,
  p_club_id bigint,
  p_slot_id bigint,
  p_player_id bigint,
  p_first_name text,
  p_last_name text,
  p_phone text,
  p_expected_start time,
  p_expected_end time,
  p_expected_price numeric,
  p_max_future integer,
  p_min_notice_minutes integer,
  p_allow_new_players boolean
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_slot court_slots%ROWTYPE;
  v_player players%ROWTYPE;
  v_existing whatsapp_booking_confirmations%ROWTYPE;
  v_player_id bigint := p_player_id;
  v_user uuid;
  v_future integer;
  v_start timestamptz;
  v_tz text;
  v_price numeric;
BEGIN
  IF p_confirmation_key IS NULL OR length(btrim(p_confirmation_key)) < 8 THEN
    RAISE EXCEPTION 'RESERVATION:La confirmación no es válida';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('wa-book:' || p_confirmation_key));

  SELECT * INTO v_existing
  FROM whatsapp_booking_confirmations
  WHERE confirmation_key = p_confirmation_key;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'ok', true,
      'duplicate', true,
      'slot_id', v_existing.slot_id,
      'player_id', v_existing.player_id
    );
  END IF;

  SELECT * INTO v_slot FROM court_slots WHERE id = p_slot_id FOR UPDATE;
  IF NOT FOUND OR v_slot.club_id <> p_club_id THEN
    RAISE EXCEPTION 'RESERVATION:No se encontró el turno';
  END IF;
  IF v_slot.start_time <> p_expected_start OR v_slot.end_time <> p_expected_end THEN
    RAISE EXCEPTION 'RESERVATION:CHANGED';
  END IF;
  IF v_slot.reservation_status = 'reserved' THEN
    RAISE EXCEPTION 'RESERVATION:TAKEN';
  END IF;
  IF reservation_slot_has_record(v_slot) THEN
    RAISE EXCEPTION 'RESERVATION:TAKEN';
  END IF;
  IF court_slot_is_blocked(v_slot.court_id, v_slot.slot_date, v_slot.start_time, v_slot.end_time) THEN
    RAISE EXCEPTION 'RESERVATION:TAKEN';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM courts c
    WHERE c.id = v_slot.court_id AND c.club_id = p_club_id AND c.is_active
  ) THEN
    RAISE EXCEPTION 'RESERVATION:Esa cancha no está disponible';
  END IF;

  SELECT timezone INTO v_tz FROM clubs WHERE id = p_club_id AND is_active;
  IF v_tz IS NULL THEN
    RAISE EXCEPTION 'RESERVATION:El complejo no está disponible';
  END IF;

  v_start := (v_slot.slot_date + v_slot.start_time) AT TIME ZONE v_tz;
  IF v_start < now() + make_interval(mins => GREATEST(COALESCE(p_min_notice_minutes, 0), 0)) THEN
    RAISE EXCEPTION 'RESERVATION:NOTICE';
  END IF;

  IF p_expected_price IS NOT NULL THEN
    SELECT cp.price_per_player INTO v_price
    FROM court_pricing cp
    WHERE cp.club_id = p_club_id
      AND cp.court_id = v_slot.court_id
      AND cp.valid_from <= v_slot.slot_date
      AND (cp.valid_until IS NULL OR cp.valid_until > v_slot.slot_date)
      AND (
        (cp.end_time > cp.start_time AND v_slot.start_time >= cp.start_time AND v_slot.start_time < cp.end_time)
        OR (cp.end_time < cp.start_time AND (v_slot.start_time >= cp.start_time OR v_slot.start_time < cp.end_time))
      )
    ORDER BY cp.start_time DESC
    LIMIT 1;
    IF v_price IS NULL OR v_price <> p_expected_price THEN
      RAISE EXCEPTION 'RESERVATION:CHANGED';
    END IF;
  END IF;

  IF v_player_id IS NULL THEN
    IF NOT COALESCE(p_allow_new_players, false) THEN
      RAISE EXCEPTION 'RESERVATION:NEW_PLAYERS_OFF';
    END IF;
    IF nullif(btrim(p_first_name), '') IS NULL OR nullif(btrim(p_last_name), '') IS NULL OR nullif(btrim(p_phone), '') IS NULL THEN
      RAISE EXCEPTION 'RESERVATION:Faltan el nombre, el apellido y el teléfono';
    END IF;
    SELECT ur.user_id INTO v_user
    FROM user_roles ur
    WHERE ur.club_id = p_club_id
    ORDER BY ur.user_id
    LIMIT 1;
    IF v_user IS NULL THEN
      SELECT p.user_uid INTO v_user FROM players p WHERE p.club_id = p_club_id LIMIT 1;
    END IF;
    IF v_user IS NULL THEN
      RAISE EXCEPTION 'RESERVATION:No se pudo registrar el jugador';
    END IF;
    INSERT INTO players (user_uid, club_id, first_name, last_name, phone, status)
    VALUES (v_user, p_club_id, btrim(p_first_name), btrim(p_last_name), btrim(p_phone), 'active')
    RETURNING * INTO v_player;
    v_player_id := v_player.id;
  ELSE
    SELECT * INTO v_player FROM players WHERE id = v_player_id AND club_id = p_club_id;
    IF NOT FOUND OR v_player.status <> 'active' THEN
      RAISE EXCEPTION 'RESERVATION:PLAYER';
    END IF;
  END IF;

  IF p_max_future IS NOT NULL THEN
    SELECT count(*) INTO v_future
    FROM court_slots cs
    WHERE cs.club_id = p_club_id
      AND cs.reserved_player_id = v_player_id
      AND cs.reservation_status = 'reserved'
      AND cs.reservation_source = 'manual'
      AND ((cs.slot_date + cs.start_time) AT TIME ZONE v_tz) > now();
    IF v_future >= p_max_future THEN
      RAISE EXCEPTION 'RESERVATION:LIMIT';
    END IF;
  END IF;

  UPDATE court_slots
  SET reservation_status = 'reserved',
      reserved_player_id = v_player_id,
      reservation_source = 'manual',
      fixed_booking_id = NULL,
      reservation_detached = TRUE,
      reservation_channel = 'whatsapp',
      reserved_at = now()
  WHERE id = v_slot.id
    AND reservation_status = 'free';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'RESERVATION:TAKEN';
  END IF;

  INSERT INTO court_reservation_events (
    club_id, slot_id, player_id, action, channel, slot_date, start_time, end_time, court_id
  ) VALUES (
    p_club_id, v_slot.id, v_player_id, 'reserved', 'whatsapp',
    v_slot.slot_date, v_slot.start_time, v_slot.end_time, v_slot.court_id
  );

  INSERT INTO whatsapp_booking_confirmations (
    confirmation_key, contact_id, club_id, slot_id, player_id, status
  ) VALUES (
    p_confirmation_key, p_contact_id, p_club_id, v_slot.id, v_player_id, 'confirmed'
  );

  INSERT INTO whatsapp_contact_players (contact_id, club_id, player_id)
  VALUES (p_contact_id, p_club_id, v_player_id)
  ON CONFLICT (contact_id, club_id) DO UPDATE SET player_id = EXCLUDED.player_id;

  RETURN jsonb_build_object(
    'ok', true,
    'duplicate', false,
    'slot_id', v_slot.id,
    'player_id', v_player_id,
    'court_id', v_slot.court_id,
    'slot_date', v_slot.slot_date,
    'start_time', v_slot.start_time,
    'end_time', v_slot.end_time
  );
END;
$$;

CREATE OR REPLACE FUNCTION whatsapp_cancel_court_reservation(
  p_confirmation_key text,
  p_contact_id bigint,
  p_club_id bigint,
  p_slot_id bigint,
  p_player_id bigint,
  p_min_notice_minutes integer
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_slot court_slots%ROWTYPE;
  v_existing whatsapp_booking_confirmations%ROWTYPE;
  v_tz text;
  v_start timestamptz;
BEGIN
  IF p_confirmation_key IS NULL OR length(btrim(p_confirmation_key)) < 8 THEN
    RAISE EXCEPTION 'RESERVATION:La confirmación no es válida';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('wa-cancel:' || p_confirmation_key));

  SELECT * INTO v_existing
  FROM whatsapp_booking_confirmations
  WHERE confirmation_key = p_confirmation_key;
  IF FOUND THEN
    RETURN jsonb_build_object('ok', true, 'duplicate', true, 'slot_id', v_existing.slot_id);
  END IF;

  SELECT * INTO v_slot FROM court_slots WHERE id = p_slot_id FOR UPDATE;
  IF NOT FOUND OR v_slot.club_id <> p_club_id THEN
    RAISE EXCEPTION 'RESERVATION:No se encontró la reserva';
  END IF;
  IF v_slot.reservation_status <> 'reserved'
     OR v_slot.reserved_player_id IS DISTINCT FROM p_player_id
     OR v_slot.reservation_source IS DISTINCT FROM 'manual'
     OR v_slot.reservation_channel IS DISTINCT FROM 'whatsapp' THEN
    RAISE EXCEPTION 'RESERVATION:NOT_ALLOWED';
  END IF;
  IF reservation_slot_has_record(v_slot) THEN
    RAISE EXCEPTION 'RESERVATION:HAS_RECORD';
  END IF;

  SELECT timezone INTO v_tz FROM clubs WHERE id = p_club_id;
  v_start := (v_slot.slot_date + v_slot.start_time) AT TIME ZONE COALESCE(v_tz, 'America/Argentina/Buenos_Aires');
  IF v_start <= now() THEN
    RAISE EXCEPTION 'RESERVATION:STARTED';
  END IF;
  -- Exactamente el mínimo de anticipación se permite: se rechaza solo si falta menos.
  IF v_start < now() + make_interval(mins => GREATEST(COALESCE(p_min_notice_minutes, 0), 0)) THEN
    RAISE EXCEPTION 'RESERVATION:LATE';
  END IF;

  INSERT INTO court_reservation_events (
    club_id, slot_id, player_id, action, channel, slot_date, start_time, end_time, court_id
  ) VALUES (
    p_club_id, v_slot.id, v_slot.reserved_player_id, 'cancelled', 'whatsapp',
    v_slot.slot_date, v_slot.start_time, v_slot.end_time, v_slot.court_id
  );

  UPDATE court_slots
  SET reservation_status = 'free',
      reserved_player_id = NULL,
      reservation_source = NULL,
      fixed_booking_id = NULL,
      reservation_detached = FALSE,
      reservation_channel = NULL,
      reserved_at = NULL
  WHERE id = v_slot.id;

  INSERT INTO whatsapp_booking_confirmations (
    confirmation_key, contact_id, club_id, slot_id, player_id, status
  ) VALUES (
    p_confirmation_key, p_contact_id, p_club_id, v_slot.id, p_player_id, 'cancelled'
  );

  RETURN jsonb_build_object('ok', true, 'duplicate', false, 'slot_id', v_slot.id);
END;
$$;

REVOKE ALL ON FUNCTION whatsapp_confirm_court_reservation(text, bigint, bigint, bigint, bigint, text, text, text, time, time, numeric, integer, integer, boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION whatsapp_cancel_court_reservation(text, bigint, bigint, bigint, bigint, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION whatsapp_confirm_court_reservation(text, bigint, bigint, bigint, bigint, text, text, text, time, time, numeric, integer, integer, boolean) TO service_role;
GRANT EXECUTE ON FUNCTION whatsapp_cancel_court_reservation(text, bigint, bigint, bigint, bigint, integer) TO service_role;
GRANT EXECUTE ON FUNCTION reserve_court_slot(bigint, bigint) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION cancel_court_reservation(bigint) TO authenticated, service_role;
