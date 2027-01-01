-- Cierra tablas de complejo que quedaron sin RLS.
-- tournament_entries y tournament_match_players se podían leer con la clave pública.
-- court_manual_expenses tiene club_id y tampoco tenía política.
-- Correr en el editor de Supabase. Se puede correr más de una vez.
-- Requiere scripts/add-club-rls.sql (can_access_club) y scripts/add-club-session.sql (enforce_actor_club).

DO $$
DECLARE
  v_table text;
  v_tables text[] := ARRAY[
    'tournament_entries',
    'tournament_match_players',
    'court_manual_expenses'
  ];
BEGIN
  FOREACH v_table IN ARRAY v_tables LOOP
    IF to_regclass('public.' || v_table) IS NULL THEN
      CONTINUE;
    END IF;

    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', v_table);
    EXECUTE format('DROP POLICY IF EXISTS club_isolation ON %I', v_table);
    EXECUTE format(
      'CREATE POLICY club_isolation ON %I FOR ALL TO authenticated USING (public.can_access_club(club_id)) WITH CHECK (public.can_access_club(club_id))',
      v_table
    );
    EXECUTE format('DROP TRIGGER IF EXISTS enforce_actor_club ON %I', v_table);
    EXECUTE format(
      'CREATE TRIGGER enforce_actor_club BEFORE INSERT OR UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION public.enforce_actor_club()',
      v_table
    );
    EXECUTE format('REVOKE ALL ON TABLE %I FROM PUBLIC, anon', v_table);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE %I TO authenticated, service_role', v_table);
  END LOOP;
END $$;

REVOKE ALL ON SEQUENCE tournament_entries_id_seq FROM PUBLIC, anon;
REVOKE ALL ON SEQUENCE tournament_match_players_id_seq FROM PUBLIC, anon;
GRANT USAGE, SELECT ON SEQUENCE tournament_entries_id_seq TO authenticated, service_role;
GRANT USAGE, SELECT ON SEQUENCE tournament_match_players_id_seq TO authenticated, service_role;

DO $$
BEGIN
  IF to_regclass('public.court_manual_expenses') IS NOT NULL THEN
    REVOKE ALL ON SEQUENCE court_manual_expenses_id_seq FROM PUBLIC, anon;
    GRANT USAGE, SELECT ON SEQUENCE court_manual_expenses_id_seq TO authenticated, service_role;
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
