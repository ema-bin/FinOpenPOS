-- Minitorneo: mismo flujo que estándar, partidos a un solo set.
-- Correr en el editor de Supabase. No modifica torneos existentes.

ALTER TABLE tournaments DROP CONSTRAINT IF EXISTS tournaments_format_check;

ALTER TABLE tournaments
  ADD CONSTRAINT tournaments_format_check
  CHECK (format IN (
    'standard',
    'minitorneo',
    'master',
    'americano_individual',
    'americano_pairs',
    'americano_mixed'
  ));
