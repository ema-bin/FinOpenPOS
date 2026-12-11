-- Al cancelar un torneo se conservan los partidos, pero la cancha queda libre.
-- La UI ya filtraba torneos cancelados; reserve_court_slot usaba court_slot_is_blocked
-- sin mirar tournaments.status y bloqueaba horarios que se veían "Libre".

CREATE OR REPLACE FUNCTION court_slot_is_blocked(
  p_court_id bigint, p_date date, p_start time, p_end time
) RETURNS boolean
LANGUAGE sql
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM class_sessions cs
    WHERE cs.court_id = p_court_id
      AND cs.session_date = p_date
      AND cs.status = 'scheduled'
      AND reservation_ranges_overlap(p_start, p_end, cs.start_time, cs.end_time)
  ) OR EXISTS (
    SELECT 1 FROM tournament_matches tm
    JOIN tournaments t ON t.id = tm.tournament_id
    WHERE tm.court_id = p_court_id
      AND tm.match_date = p_date
      AND tm.status IS DISTINCT FROM 'cancelled'
      AND t.status IS DISTINCT FROM 'cancelled'
      AND tm.start_time IS NOT NULL
      AND tm.end_time IS NOT NULL
      AND reservation_ranges_overlap(p_start, p_end, tm.start_time, tm.end_time)
  );
$$;
