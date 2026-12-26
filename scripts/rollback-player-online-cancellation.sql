-- Rollback de cancelación online.
-- No borra reservas, turnos ni jugadores.
-- Solo apaga la función. Las cancelaciones ya hechas no se revierten.

UPDATE club_player_account_settings
SET online_cancellation_enabled = FALSE;

-- En el entorno, poner:
-- PLAYER_ONLINE_CANCELLATION_ENABLED=false
