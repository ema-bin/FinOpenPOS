-- Descuento manual de inscripción: el mismo porcentaje que la categoría inferior.
-- La UI de pagos lo marca por jugador; sin esta columna el guardado de ese tilde falla.

ALTER TABLE tournament_registration_payments
  ADD COLUMN IF NOT EXISTS apply_registration_discount BOOLEAN NOT NULL DEFAULT FALSE;
