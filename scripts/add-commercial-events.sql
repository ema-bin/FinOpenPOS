-- Registro comercial append-only. Correr después de scripts/add-commercial-plans.sql.
-- Se puede correr más de una vez. No cambia planes, solicitudes ni clubes.
-- No hay UPDATE ni DELETE: un evento no se corrige.
-- Si el alta autogestionada se descarta, el evento se va con el complejo.

CREATE TABLE IF NOT EXISTS commercial_events (
    id          BIGSERIAL PRIMARY KEY,
    event_type  TEXT NOT NULL CHECK (event_type IN (
        'trial_activated',
        'plan_viewed',
        'limit_reached',
        'expansion_requested',
        'full_access_requested',
        'request_approved',
        'converted_off_trial'
    )),
    club_id     BIGINT NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
    actor_id    UUID,
    payload     JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS commercial_events_club_created
    ON commercial_events (club_id, created_at DESC);

CREATE INDEX IF NOT EXISTS commercial_events_type_created
    ON commercial_events (event_type, created_at DESC);

ALTER TABLE commercial_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE commercial_events FROM PUBLIC, anon, authenticated, service_role;
GRANT INSERT, SELECT ON TABLE commercial_events TO service_role;
GRANT USAGE, SELECT ON SEQUENCE commercial_events_id_seq TO service_role;
