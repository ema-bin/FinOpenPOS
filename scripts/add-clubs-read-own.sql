-- Cada usuario lee la ficha de su propio complejo. No puede escribirla.
-- apply_fixed_bookings, save_court_fixed_booking y club_slot_matches corren con los permisos del usuario
-- y leen clubs. Sin esta política no ven la fila, y la semana se genera sin turnos fijos.
-- Se puede correr más de una vez.

DROP POLICY IF EXISTS club_read_own ON clubs;
CREATE POLICY club_read_own ON clubs
    FOR SELECT TO authenticated
    USING (public.can_access_club(id));

GRANT SELECT ON TABLE clubs TO authenticated;
