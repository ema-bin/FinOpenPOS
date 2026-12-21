-- Portal público de jugadores — etapa 1.
-- Correr en el SQL editor de Supabase. Se puede correr más de una vez.
-- No publica complejos existentes: la página pública nace deshabilitada.

CREATE TABLE IF NOT EXISTS club_public_pages (
  club_id BIGINT PRIMARY KEY REFERENCES clubs(id) ON DELETE CASCADE,
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  listed BOOLEAN NOT NULL DEFAULT FALSE,
  slug TEXT,
  public_name TEXT,
  short_description TEXT,
  description TEXT,
  cover_url TEXT,
  address TEXT,
  maps_url TEXT,
  instagram_url TEXT,
  website_url TEXT,
  public_whatsapp TEXT,
  public_phone TEXT,
  opening_hours TEXT,
  amenities TEXT[] NOT NULL DEFAULT '{}',
  availability_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  show_prices BOOLEAN NOT NULL DEFAULT FALSE,
  show_occupied BOOLEAN NOT NULL DEFAULT TRUE,
  whatsapp_requests_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  whatsapp_message_prefix TEXT,
  info_message TEXT,
  show_ads BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT club_public_pages_slug_format CHECK (
    slug IS NULL OR slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_club_public_pages_slug
  ON club_public_pages (slug)
  WHERE slug IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_club_public_pages_listed
  ON club_public_pages (listed, enabled)
  WHERE enabled = TRUE AND listed = TRUE;

CREATE TABLE IF NOT EXISTS club_public_slug_redirects (
  slug TEXT PRIMARY KEY,
  club_id BIGINT NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT club_public_slug_redirects_format CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$')
);

CREATE INDEX IF NOT EXISTS idx_club_public_slug_redirects_club
  ON club_public_slug_redirects (club_id);

CREATE TABLE IF NOT EXISTS club_public_courts (
  club_id BIGINT NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  court_id BIGINT NOT NULL REFERENCES courts(id) ON DELETE CASCADE,
  PRIMARY KEY (club_id, court_id)
);

CREATE TABLE IF NOT EXISTS club_public_closed_dates (
  club_id BIGINT NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  closed_date DATE NOT NULL,
  PRIMARY KEY (club_id, closed_date)
);

ALTER TABLE advertisements
  ADD COLUMN IF NOT EXISTS show_on_public_page BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE club_public_pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE club_public_slug_redirects ENABLE ROW LEVEL SECURITY;
ALTER TABLE club_public_courts ENABLE ROW LEVEL SECURITY;
ALTER TABLE club_public_closed_dates ENABLE ROW LEVEL SECURITY;
