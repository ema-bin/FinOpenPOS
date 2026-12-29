-- Clases y torneos dentro del balance de canchas. Correr en el editor de Supabase.
-- Se puede correr más de una vez. No borra datos.

BEGIN;

-- A qué cuenta de Mercado Pago (un medio de cancha) entra un medio de clases o torneos.
ALTER TABLE payment_methods
    ADD COLUMN IF NOT EXISTS settlement_method_id BIGINT REFERENCES payment_methods(id) ON DELETE SET NULL;

-- Porcentaje de las inscripciones que se reparte en efectivo. En el torneo, NULL usa el del complejo.
ALTER TABLE clubs
    ADD COLUMN IF NOT EXISTS tournament_prize_percent NUMERIC(5, 2) NOT NULL DEFAULT 0
        CHECK (tournament_prize_percent BETWEEN 0 AND 100);

ALTER TABLE tournaments
    ADD COLUMN IF NOT EXISTS prize_percent NUMERIC(5, 2)
        CHECK (prize_percent BETWEEN 0 AND 100);

-- Cuándo se pagó la inscripción. Las que ya estaban pagas toman su última modificación,
-- o la fecha de carga si esa modificación fue de un script que tocó varios torneos a la vez.
ALTER TABLE tournament_registration_payments
    ADD COLUMN IF NOT EXISTS apply_registration_discount BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ;

ALTER TABLE tournament_registration_payments
    DISABLE TRIGGER trigger_update_tournament_registration_payments_updated_at;

UPDATE tournament_registration_payments
SET paid_at = (
    CASE
        WHEN updated_at IN (
            SELECT updated_at
            FROM tournament_registration_payments
            GROUP BY updated_at
            HAVING COUNT(DISTINCT tournament_id) > 1
        ) THEN created_at
        ELSE updated_at
    END
) AT TIME ZONE 'UTC'
WHERE has_paid AND paid_at IS NULL;

ALTER TABLE tournament_registration_payments
    ENABLE TRIGGER trigger_update_tournament_registration_payments_updated_at;

CREATE OR REPLACE FUNCTION public.set_tournament_registration_paid_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    IF NOT NEW.has_paid THEN
        NEW.paid_at := NULL;
    ELSIF NEW.paid_at IS NULL THEN
        NEW.paid_at := NOW();
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS set_tournament_registration_paid_at ON tournament_registration_payments;
CREATE TRIGGER set_tournament_registration_paid_at
    BEFORE INSERT OR UPDATE ON tournament_registration_payments
    FOR EACH ROW EXECUTE FUNCTION public.set_tournament_registration_paid_at();

CREATE INDEX IF NOT EXISTS tournament_registration_payments_club_paid_idx
    ON tournament_registration_payments (club_id, paid_at);

-- Permite marcar un cobro de Mercado Pago contra una cuota de clases o una inscripción.
ALTER TABLE mp_settlement_matches
    ADD COLUMN IF NOT EXISTS order_id BIGINT,
    ADD COLUMN IF NOT EXISTS class_charge_id BIGINT,
    ADD COLUMN IF NOT EXISTS tournament_payment_id BIGINT;

ALTER TABLE mp_settlement_matches
    DROP CONSTRAINT IF EXISTS mp_settlement_matches_kind_check;

ALTER TABLE mp_settlement_matches
    ADD CONSTRAINT mp_settlement_matches_kind_check
    CHECK (kind IN ('court_seat', 'pack', 'order', 'class_charge', 'tournament_payment', 'yield', 'withdrawal', 'ignored'));

COMMIT;

NOTIFY pgrst, 'reload schema';
