-- La reserva desde el calendario inserta en court_reservation_events.
-- El script de reservas de WhatsApp activó RLS en esa tabla y no creó política,
-- así que Postgres rechaza el alta: "new row violates row-level security policy".
-- Correr una vez en el SQL editor. Se puede correr más de una vez.

ALTER TABLE court_reservation_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS club_isolation ON court_reservation_events;
CREATE POLICY club_isolation ON court_reservation_events
  FOR ALL TO authenticated
  USING (public.can_access_club(club_id))
  WITH CHECK (public.can_access_club(club_id));

GRANT SELECT, INSERT ON TABLE court_reservation_events TO authenticated, service_role;
GRANT USAGE, SELECT ON SEQUENCE court_reservation_events_id_seq TO authenticated, service_role;
