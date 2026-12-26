-- Rollback de reservas online.
-- No borra reservas, turnos ni jugadores.
-- Solo apaga la función. Las reservas web ya confirmadas quedan en la agenda.

UPDATE club_player_account_settings
SET online_booking_enabled = FALSE;

-- En el entorno, poner:
-- PLAYER_ONLINE_BOOKING_ENABLED=false
