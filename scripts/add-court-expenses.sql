-- Gastos y retiros en Balance de canchas:
-- 1) Clasificación (gasto / retiro) y medio de pago vinculado en movimientos de Mercado Pago.
-- 2) Tabla de gastos manuales de cancha con fecha modificable.
-- Correr en el editor de Supabase. Se puede correr más de una vez. No borra datos.

ALTER TABLE mp_settlement_rows
    ADD COLUMN IF NOT EXISTS expense_category TEXT CHECK (expense_category IN ('expense', 'withdrawal')),
    ADD COLUMN IF NOT EXISTS linked_payment_method_id INTEGER REFERENCES payment_methods(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS court_manual_expenses (
    id BIGSERIAL PRIMARY KEY,
    club_id INTEGER NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
    expense_date DATE NOT NULL,
    payment_method_id INTEGER NOT NULL REFERENCES payment_methods(id) ON DELETE RESTRICT,
    category TEXT NOT NULL DEFAULT 'expense' CHECK (category IN ('expense', 'withdrawal')),
    amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
    description TEXT,
    created_by UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_court_manual_expenses_club_date
    ON court_manual_expenses (club_id, expense_date);

NOTIFY pgrst, 'reload schema';
