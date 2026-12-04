-- Auditoría de la administración global. Correr después de scripts/add-commercial-plans.sql
-- y scripts/add-access-requests.sql. Se puede correr más de una vez.
-- No cambia planes ni solicitudes. La escribe el servidor, con el service role.

CREATE TABLE IF NOT EXISTS platform_audit (
    id          BIGSERIAL PRIMARY KEY,
    actor_id    UUID NOT NULL,
    club_id     BIGINT REFERENCES clubs(id),
    action      TEXT NOT NULL,
    before      JSONB,
    after       JSONB,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS platform_audit_club_created
    ON platform_audit (club_id, created_at DESC);

ALTER TABLE platform_audit ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE platform_audit FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE platform_audit TO service_role;
GRANT USAGE, SELECT ON SEQUENCE platform_audit_id_seq TO service_role;
