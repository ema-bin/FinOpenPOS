-- Catálogo comercial: planes, capacidades, asignación y excepciones.
-- Correr en el editor de Supabase después de scripts/add-clubs.sql.
-- Se puede correr más de una vez. No pisa límites ya editados ni una asignación existente.
-- Los clubes que ya existen quedan en Legacy, sin tope y sin vencimiento.
-- El Trial vigente nace sin topes numéricos: se configuran en plan_capabilities, no en la aplicación.

CREATE TABLE IF NOT EXISTS capability_keys (
    key         TEXT PRIMARY KEY,
    kind        TEXT NOT NULL CHECK (kind IN ('limit', 'module')),
    label       TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS plans (
    id                  BIGSERIAL PRIMARY KEY,
    code                TEXT NOT NULL UNIQUE,
    name                TEXT NOT NULL,
    kind                TEXT NOT NULL CHECK (kind IN ('trial', 'legacy', 'commercial')),
    is_current_trial    BOOLEAN NOT NULL DEFAULT FALSE,
    expiry_behavior     TEXT NOT NULL DEFAULT 'none' CHECK (expiry_behavior IN ('none', 'read_only')),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS plans_one_current_trial
    ON plans (is_current_trial)
    WHERE is_current_trial;

CREATE TABLE IF NOT EXISTS plan_capabilities (
    plan_id         BIGINT NOT NULL REFERENCES plans(id),
    capability_key  TEXT NOT NULL REFERENCES capability_keys(key),
    enabled         BOOLEAN NOT NULL,
    limit_value     INTEGER CHECK (limit_value IS NULL OR limit_value >= 0),
    PRIMARY KEY (plan_id, capability_key)
);

CREATE TABLE IF NOT EXISTS club_plan_assignments (
    club_id         BIGINT PRIMARY KEY REFERENCES clubs(id),
    plan_id         BIGINT NOT NULL REFERENCES plans(id),
    starts_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ends_at         TIMESTAMPTZ,
    status          TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'read_only')),
    assigned_by     UUID,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT club_plan_assignments_dates_check CHECK (ends_at IS NULL OR ends_at > starts_at)
);

CREATE TABLE IF NOT EXISTS club_capability_overrides (
    id              BIGSERIAL PRIMARY KEY,
    club_id         BIGINT NOT NULL REFERENCES clubs(id),
    capability_key  TEXT NOT NULL REFERENCES capability_keys(key),
    enabled         BOOLEAN NOT NULL,
    limit_value     INTEGER CHECK (limit_value IS NULL OR limit_value >= 0),
    reason          TEXT NOT NULL,
    starts_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ends_at         TIMESTAMPTZ,
    created_by      UUID,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT club_capability_overrides_dates_check CHECK (ends_at IS NULL OR ends_at > starts_at),
    UNIQUE (club_id, capability_key)
);

INSERT INTO capability_keys (key, kind, label)
VALUES
    ('courts', 'limit', 'Canchas'),
    ('users', 'limit', 'Usuarios'),
    ('players', 'limit', 'Jugadores'),
    ('advertisements', 'limit', 'Publicidades'),
    ('module_reservations', 'module', 'Turnos'),
    ('module_classes', 'module', 'Clases'),
    ('module_tournaments', 'module', 'Torneos'),
    ('module_packs', 'module', 'Packs'),
    ('module_buffet', 'module', 'Cantina')
ON CONFLICT (key) DO NOTHING;

INSERT INTO plans (code, name, kind, is_current_trial, expiry_behavior)
VALUES
    ('legacy', 'Legacy', 'legacy', FALSE, 'none'),
    ('trial', 'Trial', 'trial', TRUE, 'none')
ON CONFLICT (code) DO NOTHING;

-- Misma capacidad para los dos planes. Un tope nulo significa sin límite.
-- Repetir el script no vuelve a escribir una fila que ya se haya editado.
INSERT INTO plan_capabilities (plan_id, capability_key, enabled, limit_value)
SELECT p.id, k.key, TRUE, NULL
FROM plans p
CROSS JOIN capability_keys k
WHERE p.code IN ('legacy', 'trial')
ON CONFLICT (plan_id, capability_key) DO NOTHING;

INSERT INTO club_plan_assignments (club_id, plan_id, starts_at, status)
SELECT c.id, p.id, c.created_at, 'active'
FROM clubs c
JOIN plans p ON p.code = 'legacy'
WHERE NOT EXISTS (
    SELECT 1 FROM club_plan_assignments a WHERE a.club_id = c.id
);

ALTER TABLE capability_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE plan_capabilities ENABLE ROW LEVEL SECURITY;
ALTER TABLE club_plan_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE club_capability_overrides ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS capability_keys_read ON capability_keys;
CREATE POLICY capability_keys_read ON capability_keys
    FOR SELECT TO authenticated
    USING (TRUE);

DROP POLICY IF EXISTS plans_read ON plans;
CREATE POLICY plans_read ON plans
    FOR SELECT TO authenticated
    USING (TRUE);

DROP POLICY IF EXISTS plan_capabilities_read ON plan_capabilities;
CREATE POLICY plan_capabilities_read ON plan_capabilities
    FOR SELECT TO authenticated
    USING (TRUE);

DROP POLICY IF EXISTS club_plan_read ON club_plan_assignments;
CREATE POLICY club_plan_read ON club_plan_assignments
    FOR SELECT TO authenticated
    USING (public.can_access_club(club_id));

DROP POLICY IF EXISTS club_capability_override_read ON club_capability_overrides;
CREATE POLICY club_capability_override_read ON club_capability_overrides
    FOR SELECT TO authenticated
    USING (public.can_access_club(club_id));

GRANT SELECT ON TABLE capability_keys, plans, plan_capabilities, club_plan_assignments, club_capability_overrides TO authenticated;
GRANT ALL ON TABLE capability_keys, plans, plan_capabilities, club_plan_assignments, club_capability_overrides TO service_role;
GRANT USAGE, SELECT ON SEQUENCE plans_id_seq, club_capability_overrides_id_seq TO service_role;
