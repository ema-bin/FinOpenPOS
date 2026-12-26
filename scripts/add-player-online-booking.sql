-- Reservas online de jugadores.
-- Correr después de add-player-accounts.sql y add-whatsapp-bookings.sql.
-- Aditivo: no borra reservas, turnos ni jugadores.
-- Las reservas online quedan apagadas hasta activarlas por complejo.

ALTER TABLE club_player_account_settings
  ADD COLUMN IF NOT EXISTS online_booking_enabled BOOLEAN NOT NULL DEFAULT FALSE;

DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'court_slots'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%reservation_channel%'
  LOOP
    EXECUTE format('ALTER TABLE court_slots DROP CONSTRAINT %I', r.conname);
  END LOOP;
END $$;

ALTER TABLE court_slots
  ADD CONSTRAINT court_slots_reservation_channel_check
  CHECK (reservation_channel IS NULL OR reservation_channel IN ('admin', 'whatsapp', 'web'));

DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'court_reservation_events'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%channel%'
  LOOP
    EXECUTE format('ALTER TABLE court_reservation_events DROP CONSTRAINT %I', r.conname);
  END LOOP;
END $$;

ALTER TABLE court_reservation_events
  ADD CONSTRAINT court_reservation_events_channel_check
  CHECK (channel IN ('admin', 'whatsapp', 'web'));

CREATE TABLE IF NOT EXISTS player_booking_confirmations (
  confirmation_key TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  club_id BIGINT NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  slot_id BIGINT NOT NULL REFERENCES court_slots(id) ON DELETE CASCADE,
  player_id BIGINT NOT NULL REFERENCES players(id) ON DELETE RESTRICT,
  status TEXT NOT NULL CHECK (status IN ('confirmed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_player_booking_confirmations_user
  ON player_booking_confirmations (user_id, created_at DESC);

ALTER TABLE player_booking_confirmations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE player_booking_confirmations FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE player_booking_confirmations TO service_role;

CREATE OR REPLACE FUNCTION player_confirm_court_reservation(
  p_confirmation_key text,
  p_user_id uuid,
  p_club_id bigint,
  p_slot_id bigint,
  p_player_id bigint,
  p_expected_start time,
  p_expected_end time,
  p_expected_price numeric,
  p_max_future integer,
  p_min_notice_minutes integer
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_slot court_slots%ROWTYPE;
  v_player players%ROWTYPE;
  v_existing player_booking_confirmations%ROWTYPE;
  v_future integer;
  v_start timestamptz;
  v_tz text;
  v_price numeric;
BEGIN
  IF p_confirmation_key IS NULL OR length(btrim(p_confirmation_key)) < 8 THEN
    RAISE EXCEPTION 'RESERVATION:La confirmación no es válida';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('web-book:' || p_confirmation_key));

  SELECT * INTO v_existing
  FROM player_booking_confirmations
  WHERE confirmation_key = p_confirmation_key;

  IF FOUND THEN
    IF v_existing.user_id <> p_user_id THEN
      RAISE EXCEPTION 'RESERVATION:La confirmación no es válida';
    END IF;
    RETURN jsonb_build_object(
      'ok', true,
      'duplicate', true,
      'slot_id', v_existing.slot_id,
      'player_id', v_existing.player_id
    );
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM player_account_links l
    WHERE l.user_id = p_user_id
      AND l.club_id = p_club_id
      AND l.player_id = p_player_id
      AND l.status = 'ACTIVE'
  ) THEN
    RAISE EXCEPTION 'RESERVATION:LINK';
  END IF;

  SELECT * INTO v_slot FROM court_slots WHERE id = p_slot_id FOR UPDATE;
  IF NOT FOUND OR v_slot.club_id <> p_club_id THEN
    RAISE EXCEPTION 'RESERVATION:No se encontró el turno';
  END IF;
  IF v_slot.start_time <> p_expected_start OR v_slot.end_time <> p_expected_end THEN
    RAISE EXCEPTION 'RESERVATION:CHANGED';
  END IF;
  IF v_slot.reservation_status = 'reserved' OR reservation_slot_has_record(v_slot) THEN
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

  SELECT * INTO v_player FROM players WHERE id = p_player_id AND club_id = p_club_id;
  IF NOT FOUND OR v_player.status <> 'active' THEN
    RAISE EXCEPTION 'RESERVATION:PLAYER';
  END IF;

  IF p_max_future IS NOT NULL THEN
    SELECT count(*) INTO v_future
    FROM court_slots cs
    WHERE cs.club_id = p_club_id
      AND cs.reserved_player_id = p_player_id
      AND cs.reservation_status = 'reserved'
      AND cs.reservation_source = 'manual'
      AND ((cs.slot_date + cs.start_time) AT TIME ZONE v_tz) > now();
    IF v_future >= p_max_future THEN
      RAISE EXCEPTION 'RESERVATION:LIMIT';
    END IF;
  END IF;

  UPDATE court_slots
  SET reservation_status = 'reserved',
      reserved_player_id = p_player_id,
      reservation_source = 'manual',
      fixed_booking_id = NULL,
      reservation_detached = TRUE,
      reservation_channel = 'web',
      reserved_at = now()
  WHERE id = v_slot.id
    AND reservation_status = 'free';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'RESERVATION:TAKEN';
  END IF;

  INSERT INTO court_reservation_events (
    club_id, slot_id, player_id, action, channel, slot_date, start_time, end_time, court_id
  ) VALUES (
    p_club_id, v_slot.id, p_player_id, 'reserved', 'web',
    v_slot.slot_date, v_slot.start_time, v_slot.end_time, v_slot.court_id
  );

  INSERT INTO player_booking_confirmations (
    confirmation_key, user_id, club_id, slot_id, player_id, status
  ) VALUES (
    p_confirmation_key, p_user_id, p_club_id, v_slot.id, p_player_id, 'confirmed'
  );

  RETURN jsonb_build_object(
    'ok', true,
    'duplicate', false,
    'slot_id', v_slot.id,
    'player_id', p_player_id,
    'court_id', v_slot.court_id,
    'slot_date', v_slot.slot_date,
    'start_time', v_slot.start_time,
    'end_time', v_slot.end_time
  );
END;
$$;

REVOKE ALL ON FUNCTION player_confirm_court_reservation(text, uuid, bigint, bigint, bigint, time, time, numeric, integer, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION player_confirm_court_reservation(text, uuid, bigint, bigint, bigint, time, time, numeric, integer, integer) TO service_role;
