-- Americanos de pádel. Correr en el editor de Supabase.
-- Agrega formatos y tablas. No borra torneos ni cambia los que ya existen.
-- standard y master siguen igual.

ALTER TABLE tournaments DROP CONSTRAINT IF EXISTS tournaments_format_check;

ALTER TABLE tournaments
  ADD CONSTRAINT tournaments_format_check
  CHECK (format IN (
    'standard',
    'master',
    'americano_individual',
    'americano_pairs',
    'americano_mixed'
  ));

ALTER TABLE tournaments ADD COLUMN IF NOT EXISTS points_target INTEGER;
ALTER TABLE tournaments ADD COLUMN IF NOT EXISTS americano_rounds INTEGER;
ALTER TABLE tournaments ADD COLUMN IF NOT EXISTS transition_minutes INTEGER NOT NULL DEFAULT 3;
ALTER TABLE tournaments ADD COLUMN IF NOT EXISTS start_time TIME;
ALTER TABLE tournaments ADD COLUMN IF NOT EXISTS max_entries INTEGER;
ALTER TABLE tournaments ADD COLUMN IF NOT EXISTS americano_fixture_stale BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE tournaments ADD COLUMN IF NOT EXISTS americano_duration_custom BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE tournament_matches ADD COLUMN IF NOT EXISTS round_number INTEGER;
ALTER TABLE tournament_matches ADD COLUMN IF NOT EXISTS wave_number INTEGER;
ALTER TABLE tournament_matches ADD COLUMN IF NOT EXISTS points_team1 INTEGER;
ALTER TABLE tournament_matches ADD COLUMN IF NOT EXISTS points_team2 INTEGER;

CREATE TABLE IF NOT EXISTS tournament_entries (
    id            BIGSERIAL PRIMARY KEY,
    club_id       BIGINT NOT NULL REFERENCES clubs(id),
    tournament_id BIGINT NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
    player_id     BIGINT NOT NULL REFERENCES players(id),
    user_uid      UUID NOT NULL,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tournament_id, player_id)
);

CREATE INDEX IF NOT EXISTS tournament_entries_tournament_id
    ON tournament_entries (tournament_id);

CREATE TABLE IF NOT EXISTS tournament_match_players (
    id         BIGSERIAL PRIMARY KEY,
    club_id    BIGINT NOT NULL REFERENCES clubs(id),
    match_id   BIGINT NOT NULL REFERENCES tournament_matches(id) ON DELETE CASCADE,
    side       SMALLINT NOT NULL CHECK (side IN (1, 2)),
    player_id  BIGINT NOT NULL REFERENCES players(id),
    user_uid   UUID NOT NULL,
    UNIQUE (match_id, player_id)
);

CREATE INDEX IF NOT EXISTS tournament_match_players_match_id
    ON tournament_match_players (match_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON tournament_entries TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON tournament_match_players TO authenticated, service_role;
GRANT USAGE, SELECT ON SEQUENCE tournament_entries_id_seq TO authenticated, service_role;
GRANT USAGE, SELECT ON SEQUENCE tournament_match_players_id_seq TO authenticated, service_role;
