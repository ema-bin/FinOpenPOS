-- Cancelación online de jugadores y bitácora de reservas.
-- Correr después de add-player-online-booking.sql.
-- Se puede correr más de una vez.
-- El jugador cancela cualquier turno suyo (web, WhatsApp o cargado por el club).
-- En un turno fijo puede liberar solo el día ya generado de la semana actual o la siguiente.
-- La regla semanal del fijo no se cancela desde la app.
-- Aditivo: no borra reservas, turnos ni jugadores.
-- La cancelación online queda apagada hasta activarla por complejo.

ALTER TABLE club_player_account_settings
  ADD COLUMN IF NOT EXISTS online_cancellation_enabled BOOLEAN NOT NULL DEFAULT FALSE;

DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'player_booking_confirmations'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%status%'
  LOOP
    EXECUTE format('ALTER TABLE player_booking_confirmations DROP CONSTRAINT %I', r.conname);
  END LOOP;
END $$;

ALTER TABLE player_booking_confirmations
  ADD CONSTRAINT player_booking_confirmations_status_check
  CHECK (status IN ('confirmed', 'cancelled'));

CREATE INDEX IF NOT EXISTS idx_player_account_audit_user
  ON player_account_audit (user_id, created_at DESC);

CREATE OR REPLACE FUNCTION player_cancel_court_reservation(
  p_confirmation_key text,
  p_user_id uuid,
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
  v_existing player_booking_confirmations%ROWTYPE;
  v_tz text;
  v_start timestamptz;
  v_court_name text;
  v_today date;
  v_monday date;
BEGIN
  IF p_confirmation_key IS NULL OR length(btrim(p_confirmation_key)) < 8 THEN
    RAISE EXCEPTION 'RESERVATION:La confirmación no es válida';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('web-cancel:' || p_confirmation_key));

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
    RAISE EXCEPTION 'RESERVATION:No se encontró la reserva';
  END IF;
  IF v_slot.reservation_status <> 'reserved'
     OR v_slot.reserved_player_id IS DISTINCT FROM p_player_id
     OR v_slot.reservation_source IS NULL
     OR v_slot.reservation_source NOT IN ('manual', 'fixed') THEN
    RAISE EXCEPTION 'RESERVATION:NOT_ALLOWED';
  END IF;
  IF reservation_slot_has_record(v_slot) THEN
    RAISE EXCEPTION 'RESERVATION:HAS_RECORD';
  END IF;

  SELECT timezone INTO v_tz FROM clubs WHERE id = p_club_id;
  IF v_slot.reservation_source = 'fixed' THEN
    v_today := (now() AT TIME ZONE COALESCE(v_tz, 'America/Argentina/Buenos_Aires'))::date;
    v_monday := v_today - ((EXTRACT(DOW FROM v_today)::int + 6) % 7);
    IF v_slot.slot_date < v_monday OR v_slot.slot_date > v_monday + 13 THEN
      RAISE EXCEPTION 'RESERVATION:NOT_ALLOWED';
    END IF;
  END IF;
  v_start := (v_slot.slot_date + v_slot.start_time) AT TIME ZONE COALESCE(v_tz, 'America/Argentina/Buenos_Aires');
  IF v_start <= now() THEN
    RAISE EXCEPTION 'RESERVATION:STARTED';
  END IF;
  IF v_start < now() + make_interval(mins => GREATEST(COALESCE(p_min_notice_minutes, 0), 0)) THEN
    RAISE EXCEPTION 'RESERVATION:LATE';
  END IF;

  SELECT c.name INTO v_court_name FROM courts c WHERE c.id = v_slot.court_id;

  -- Turno fijo: se libera solo este día. La regla semanal sigue igual.
  IF v_slot.fixed_booking_id IS NOT NULL THEN
    INSERT INTO court_fixed_booking_exceptions (club_id, fixed_booking_id, slot_date)
    VALUES (p_club_id, v_slot.fixed_booking_id, v_slot.slot_date)
    ON CONFLICT (fixed_booking_id, slot_date) DO NOTHING;
  END IF;

  INSERT INTO court_reservation_events (
    club_id, slot_id, player_id, action, channel, slot_date, start_time, end_time, court_id
  ) VALUES (
    p_club_id, v_slot.id, v_slot.reserved_player_id, 'cancelled', 'web',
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

  INSERT INTO player_booking_confirmations (
    confirmation_key, user_id, club_id, slot_id, player_id, status
  ) VALUES (
    p_confirmation_key, p_user_id, p_club_id, v_slot.id, p_player_id, 'cancelled'
  );

  RETURN jsonb_build_object(
    'ok', true,
    'duplicate', false,
    'slot_id', v_slot.id,
    'player_id', p_player_id,
    'court_id', v_slot.court_id,
    'court_name', COALESCE(v_court_name, 'Cancha'),
    'slot_date', v_slot.slot_date,
    'start_time', v_slot.start_time,
    'end_time', v_slot.end_time
  );
END;
$$;

REVOKE ALL ON FUNCTION player_cancel_court_reservation(text, uuid, bigint, bigint, bigint, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION player_cancel_court_reservation(text, uuid, bigint, bigint, bigint, integer) TO service_role;
