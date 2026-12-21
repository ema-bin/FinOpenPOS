-- Permite marcar un cobro de Mercado Pago contra una venta de cantina.
-- Correr en el editor de Supabase. No borra marcas de canchas ni de packs.

ALTER TABLE mp_settlement_matches
    ADD COLUMN IF NOT EXISTS order_id BIGINT;

ALTER TABLE mp_settlement_matches
    DROP CONSTRAINT IF EXISTS mp_settlement_matches_kind_check;

ALTER TABLE mp_settlement_matches
    ADD CONSTRAINT mp_settlement_matches_kind_check
    CHECK (kind IN ('court_seat', 'pack', 'order', 'yield', 'withdrawal', 'ignored'));
