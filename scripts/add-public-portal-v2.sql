-- Portal público de jugadores — etapa 2 (rediseño).
-- Correr en el SQL editor de Supabase. Se puede correr más de una vez.
-- No publica complejos ni cambia publicidades existentes.

ALTER TABLE club_public_pages
  ADD COLUMN IF NOT EXISTS cover_position TEXT NOT NULL DEFAULT 'center',
  ADD COLUMN IF NOT EXISTS facebook_url TEXT;

ALTER TABLE club_public_pages
  DROP CONSTRAINT IF EXISTS club_public_pages_cover_position_check;
ALTER TABLE club_public_pages
  ADD CONSTRAINT club_public_pages_cover_position_check
  CHECK (cover_position IN ('center', 'top', 'bottom'));

ALTER TABLE club_public_courts
  ADD COLUMN IF NOT EXISTS public_name TEXT,
  ADD COLUMN IF NOT EXISTS selected BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE advertisements
  ADD COLUMN IF NOT EXISTS public_card_tone TEXT NOT NULL DEFAULT 'light';

ALTER TABLE advertisements
  DROP CONSTRAINT IF EXISTS advertisements_public_card_tone_check;
ALTER TABLE advertisements
  ADD CONSTRAINT advertisements_public_card_tone_check
  CHECK (public_card_tone IN ('light', 'dark'));

CREATE TABLE IF NOT EXISTS club_public_gallery (
  id BIGSERIAL PRIMARY KEY,
  club_id BIGINT NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  image_url TEXT NOT NULL,
  caption TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_club_public_gallery_club
  ON club_public_gallery (club_id, enabled, sort_order);

ALTER TABLE club_public_gallery ENABLE ROW LEVEL SECURITY;
