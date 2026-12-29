-- Corrige la fecha de pago de las inscripciones viejas. Correr en el editor de Supabase.
-- add-club-id.sql modificó todas las filas juntas, y add-balance-classes-tournaments.sql
-- tomó esa modificación como fecha de pago. Acá pasan a usar la fecha en que se cargó el pago.
-- Solo toca filas de una modificación masiva: el mismo instante exacto en más de un torneo.
-- Se puede correr más de una vez.

BEGIN;

ALTER TABLE tournament_registration_payments
    DISABLE TRIGGER trigger_update_tournament_registration_payments_updated_at;

UPDATE tournament_registration_payments
SET paid_at = created_at AT TIME ZONE 'UTC'
WHERE has_paid
  AND paid_at = updated_at AT TIME ZONE 'UTC'
  AND updated_at IN (
      SELECT updated_at
      FROM tournament_registration_payments
      GROUP BY updated_at
      HAVING COUNT(DISTINCT tournament_id) > 1
  );

ALTER TABLE tournament_registration_payments
    ENABLE TRIGGER trigger_update_tournament_registration_payments_updated_at;

COMMIT;

-- Control: en qué mes quedó cada torneo.
SELECT
    t.name AS torneo,
    t.start_date AS inicio,
    TO_CHAR(p.paid_at AT TIME ZONE 'America/Argentina/Buenos_Aires', 'YYYY-MM') AS mes_de_pago,
    COUNT(*) AS inscripciones
FROM tournament_registration_payments p
JOIN tournaments t ON t.id = p.tournament_id
WHERE p.has_paid
GROUP BY t.id, t.name, t.start_date, mes_de_pago
ORDER BY t.start_date, t.name, mes_de_pago;
