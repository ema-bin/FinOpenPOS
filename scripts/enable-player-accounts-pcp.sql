-- Activación inicial solo para PCP. Correr después de add-player-accounts.sql.
-- Requiere que el slug público del complejo sea 'pcp'.

INSERT INTO club_player_account_settings (
  club_id,
  accounts_enabled,
  link_requests_enabled,
  invitations_enabled,
  qr_enabled,
  whatsapp_otp_enabled
)
SELECT club_id, TRUE, TRUE, TRUE, TRUE, FALSE
FROM club_public_pages
WHERE slug = 'pcp'
ON CONFLICT (club_id) DO UPDATE SET
  accounts_enabled = TRUE,
  link_requests_enabled = TRUE,
  invitations_enabled = TRUE,
  qr_enabled = TRUE,
  whatsapp_otp_enabled = FALSE,
  updated_at = NOW();
