-- Descripción manual para cada movimiento de gasto de Mercado Pago. Correr en el editor de Supabase.
-- Se puede correr más de una vez. No borra datos.

ALTER TABLE mp_settlement_rows
    ADD COLUMN IF NOT EXISTS description TEXT;

NOTIFY pgrst, 'reload schema';
