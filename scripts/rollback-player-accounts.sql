-- Rollback de la etapa de cuentas de jugadores.
-- No borra Players ni historial deportivo.
-- Las tablas nuevas se pueden dejar; este script solo apaga la función.

UPDATE club_player_account_settings
SET
  accounts_enabled = FALSE,
  link_requests_enabled = FALSE,
  invitations_enabled = FALSE,
  qr_enabled = FALSE,
  whatsapp_otp_enabled = FALSE,
  updated_at = NOW();

-- En el entorno, poner:
-- PLAYER_ACCOUNTS_ENABLED=false
-- PLAYER_ACCOUNTS_LINK_REQUESTS=false
-- PLAYER_ACCOUNTS_INVITATIONS=false
-- PLAYER_ACCOUNTS_QR=false
-- PLAYER_ACCOUNTS_WHATSAPP_OTP=false
