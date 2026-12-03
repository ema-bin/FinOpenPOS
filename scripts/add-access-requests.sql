-- Solicitudes de acceso completo. Correr después de scripts/add-commercial-plans.sql.
-- Se puede correr más de una vez. No cambia el plan de ningún complejo.
-- El club crea y cancela desde la API. La plataforma cambia el resto en una fase posterior.

CREATE TABLE IF NOT EXISTS access_requests (
    id                  BIGSERIAL PRIMARY KEY,
    club_id             BIGINT NOT NULL REFERENCES clubs(id),
    user_id             UUID NOT NULL,
    intent              TEXT NOT NULL DEFAULT 'full_access' CHECK (intent IN ('full_access', 'expansion')),
    courts_requested    INTEGER CHECK (courts_requested IS NULL OR courts_requested >= 0),
    limits_to_expand    TEXT,
    features            TEXT,
    comments            TEXT,
    contact             TEXT,
    capability_key      TEXT,
    status              TEXT NOT NULL DEFAULT 'pending' CHECK (
        status IN ('pending', 'in_review', 'contacted', 'approved', 'rejected', 'cancelled')
    ),
    admin_notes         TEXT,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS access_requests_one_open
    ON access_requests (club_id)
    WHERE status IN ('pending', 'in_review', 'contacted');

ALTER TABLE access_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS access_requests_read ON access_requests;
CREATE POLICY access_requests_read ON access_requests
    FOR SELECT TO authenticated
    USING (public.can_access_club(club_id));

REVOKE ALL ON TABLE access_requests FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE access_requests TO authenticated;
GRANT ALL ON TABLE access_requests TO service_role;
GRANT USAGE, SELECT ON SEQUENCE access_requests_id_seq TO service_role;
