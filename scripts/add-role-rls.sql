-- Permisos por rol en RLS. El aislamiento por complejo sigue en can_access_club.
-- Un empleado solo opera las tablas de su rol, igual que la API.
-- Correr después de add-club-rls.sql y add-club-session.sql.
-- Se puede correr más de una vez. Los usuarios tienen que volver a entrar solo si el hook cambió; este script no toca el hook.

CREATE OR REPLACE FUNCTION public.has_permission(p_permission text, p_access text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role_id bigint;
  v_is_system boolean;
BEGIN
  IF p_permission IS NULL OR p_access IS NULL THEN
    RETURN false;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.platform_admins pa
    WHERE pa.user_id = auth.uid()
      AND pa.scope = 'full'
  ) THEN
    RETURN true;
  END IF;

  SELECT r.id, r.is_system
  INTO v_role_id, v_is_system
  FROM public.user_roles ur
  JOIN public.roles r ON r.id = ur.role_id
  WHERE ur.user_id = auth.uid();

  IF v_role_id IS NULL THEN
    RETURN false;
  END IF;
  IF v_is_system THEN
    RETURN true;
  END IF;

  IF p_access = 'write' THEN
    RETURN EXISTS (
      SELECT 1
      FROM public.role_permissions rp
      WHERE rp.role_id = v_role_id
        AND rp.permission = p_permission
        AND rp.access = 'write'
    );
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.role_permissions rp
    WHERE rp.role_id = v_role_id
      AND rp.permission = p_permission
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.has_any_permission(p_permissions text[], p_access text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM unnest(COALESCE(p_permissions, ARRAY[]::text[])) AS perm
    WHERE public.has_permission(perm, p_access)
  );
$$;

REVOKE ALL ON FUNCTION public.has_permission(text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.has_any_permission(text[], text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_permission(text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.has_any_permission(text[], text) TO authenticated, service_role;

DO $$
DECLARE
  v_table text;
  v_read text[];
  v_write text[];
  v_insert text[];
  v_update text[];
  v_delete text[];
  v_write_on_read text[];
  v_row record;
BEGIN
  FOR v_row IN
    SELECT *
    FROM (VALUES
      ('payment_methods', ARRAY['sales.operate','sales.cancel_discount','sales.reports','balance.manage','purchases.manage','courts.operate','tournaments.manage','packs.sell','packs.credits','classes.manage','closures.daily','closures.monthly','finance.manage']::text[], ARRAY['balance.manage']::text[], NULL::text[], NULL::text[], NULL::text[], ARRAY['classes.manage']::text[]),
      ('players', ARRAY['players.manage','sales.operate','sales.reports','tournaments.manage','classes.manage','courts.operate','courts.reservations','packs.sell','packs.credits','finance.manage']::text[], ARRAY['players.manage']::text[], ARRAY['players.manage','sales.operate','tournaments.manage','classes.manage','courts.operate','packs.sell']::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('advertisements', ARRAY['advertisements.manage','tournaments.manage']::text[], ARRAY['advertisements.manage']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('partners', ARRAY['balance.manage','sales.reports']::text[], ARRAY['balance.manage']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('product_categories', ARRAY['sales.operate','sales.reports','purchases.manage','products.manage','closures.daily','closures.monthly']::text[], ARRAY['products.manage']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('products', ARRAY['sales.operate','sales.reports','purchases.manage','products.manage','closures.daily','closures.monthly']::text[], ARRAY['products.manage']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('orders', ARRAY['sales.operate','sales.cancel_discount','sales.reports','closures.daily','closures.monthly']::text[], ARRAY['sales.operate','sales.cancel_discount']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('order_items', ARRAY['sales.operate','sales.cancel_discount','sales.reports','closures.daily','closures.monthly']::text[], ARRAY['sales.operate','sales.cancel_discount']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('courts', ARRAY['courts.operate','courts.pricing','courts.reservations','tournaments.manage','classes.manage','finance.manage']::text[], ARRAY['courts.pricing']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('court_slots', ARRAY['courts.operate','courts.reservations','finance.manage','classes.manage','tournaments.manage']::text[], ARRAY['courts.operate','courts.reservations']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('court_slot_day_notes', ARRAY['courts.operate','finance.manage']::text[], ARRAY['courts.operate']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('court_pricing', ARRAY['courts.operate','courts.pricing','finance.manage']::text[], ARRAY['courts.pricing']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('slot_pack_definitions', ARRAY['packs.define','packs.sell','packs.credits','finance.manage']::text[], ARRAY['packs.define']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('slot_packs', ARRAY['packs.define','packs.sell','packs.credits','courts.operate','finance.manage']::text[], ARRAY['packs.sell','packs.credits']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('player_slot_balances', ARRAY['packs.define','packs.sell','packs.credits','courts.operate','finance.manage']::text[], ARRAY['packs.sell','packs.credits','courts.operate']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('slot_credit_movements', ARRAY['packs.define','packs.sell','packs.credits','courts.operate','finance.manage']::text[], ARRAY['packs.sell','packs.credits','courts.operate']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('transactions', ARRAY['sales.operate','sales.cancel_discount','sales.reports','balance.manage','closures.daily','closures.monthly','classes.manage','purchases.manage','finance.manage']::text[], ARRAY['sales.operate','sales.cancel_discount','balance.manage','classes.manage','purchases.manage']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('daily_sales_closures', ARRAY['closures.daily','closures.monthly']::text[], ARRAY['closures.daily']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('daily_sales_closure_payment_methods', ARRAY['closures.daily','closures.monthly']::text[], ARRAY['closures.daily']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('daily_sales_closure_products', ARRAY['closures.daily','closures.monthly']::text[], ARRAY['closures.daily']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('daily_sales_closure_categories', ARRAY['closures.daily','closures.monthly']::text[], ARRAY['closures.daily']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('monthly_sales_closures', ARRAY['closures.monthly']::text[], ARRAY['closures.monthly']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('monthly_sales_closure_payment_methods', ARRAY['closures.monthly']::text[], ARRAY['closures.monthly']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('monthly_sales_closure_products', ARRAY['closures.monthly']::text[], ARRAY['closures.monthly']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('monthly_sales_closure_categories', ARRAY['closures.monthly']::text[], ARRAY['closures.monthly']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('monthly_sales_closure_days', ARRAY['closures.monthly']::text[], ARRAY['closures.monthly']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('stock_movements', ARRAY['products.manage','sales.operate','sales.reports','purchases.manage']::text[], ARRAY['products.manage','sales.operate','purchases.manage']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('suppliers', ARRAY['purchases.manage','closures.monthly']::text[], ARRAY['purchases.manage']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('purchases', ARRAY['purchases.manage','closures.monthly']::text[], ARRAY['purchases.manage']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('purchase_items', ARRAY['purchases.manage','closures.monthly']::text[], ARRAY['purchases.manage']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('tournaments', ARRAY['tournaments.manage','courts.operate','courts.reservations','finance.manage']::text[], ARRAY['tournaments.manage']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('tournament_group_slots', ARRAY['tournaments.manage','courts.operate','courts.reservations','finance.manage']::text[], ARRAY['tournaments.manage']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('tournament_teams', ARRAY['tournaments.manage','courts.operate','courts.reservations','finance.manage']::text[], ARRAY['tournaments.manage']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('tournament_registration_payments', ARRAY['tournaments.manage','finance.manage']::text[], ARRAY['tournaments.manage']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('tournament_team_schedule_restrictions', ARRAY['tournaments.manage']::text[], ARRAY['tournaments.manage']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('tournament_groups', ARRAY['tournaments.manage']::text[], ARRAY['tournaments.manage']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('tournament_group_teams', ARRAY['tournaments.manage']::text[], ARRAY['tournaments.manage']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('tournament_matches', ARRAY['tournaments.manage','courts.operate','courts.reservations','finance.manage']::text[], ARRAY['tournaments.manage']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('tournament_entries', ARRAY['tournaments.manage','courts.operate','courts.reservations','finance.manage']::text[], ARRAY['tournaments.manage']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('tournament_match_players', ARRAY['tournaments.manage','courts.operate','courts.reservations','finance.manage']::text[], ARRAY['tournaments.manage']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('tournament_group_standings', ARRAY['tournaments.manage']::text[], ARRAY['tournaments.manage']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('tournament_playoffs', ARRAY['tournaments.manage']::text[], ARRAY['tournaments.manage']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('player_tournament_points', ARRAY['tournaments.manage']::text[], ARRAY['tournaments.manage']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('tournament_registration_notified', ARRAY['tournaments.manage']::text[], ARRAY['tournaments.manage']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('tournament_ranking_point_rules', ARRAY['tournaments.manage','users.manage']::text[], ARRAY['users.manage']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('whatsapp_message_templates', ARRAY['tournaments.manage','sales.operate']::text[], ARRAY['tournaments.manage','sales.operate']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('class_professors', ARRAY['classes.manage','courts.operate','courts.reservations']::text[], ARRAY['classes.manage']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('class_professor_rates', ARRAY['classes.manage','courts.operate','courts.reservations']::text[], ARRAY['classes.manage']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('class_schedules', ARRAY['classes.manage','courts.operate','courts.reservations']::text[], ARRAY['classes.manage']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('class_enrollments', ARRAY['classes.manage','courts.operate','courts.reservations']::text[], ARRAY['classes.manage']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('class_sessions', ARRAY['classes.manage','courts.operate','courts.reservations']::text[], ARRAY['classes.manage']::text[], NULL::text[], NULL::text[], NULL::text[], ARRAY['courts.operate','courts.reservations']::text[]),
      ('class_session_players', ARRAY['classes.manage','courts.operate','courts.reservations']::text[], ARRAY['classes.manage']::text[], NULL::text[], NULL::text[], NULL::text[], ARRAY['courts.operate','courts.reservations']::text[]),
      ('class_charges', ARRAY['classes.manage']::text[], ARRAY['classes.manage']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('class_month_closures', ARRAY['classes.manage']::text[], ARRAY['classes.manage']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('court_fixed_bookings', ARRAY['courts.reservations','courts.operate']::text[], ARRAY['courts.reservations','courts.operate']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('court_fixed_booking_exceptions', ARRAY['courts.reservations','courts.operate']::text[], ARRAY['courts.reservations','courts.operate']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('court_reservation_runs', ARRAY['courts.reservations']::text[], ARRAY['courts.reservations']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('court_reservation_events', ARRAY['courts.reservations']::text[], ARRAY['courts.reservations']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('court_manual_expenses', ARRAY['finance.manage']::text[], ARRAY['finance.manage']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('signage_promotions', ARRAY['signage.manage']::text[], ARRAY['signage.manage']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('signage_playlists', ARRAY['signage.manage']::text[], ARRAY['signage.manage']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('signage_playlist_items', ARRAY['signage.manage']::text[], ARRAY['signage.manage']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('signage_screens', ARRAY['signage.manage']::text[], ARRAY['signage.manage']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('signage_schedules', ARRAY['signage.manage']::text[], ARRAY['signage.manage']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[]),
      ('signage_overrides', ARRAY['signage.manage']::text[], ARRAY['signage.manage']::text[], NULL::text[], NULL::text[], NULL::text[], NULL::text[])
    ) AS t(table_name, read_perms, write_perms, insert_perms, update_perms, delete_perms, write_on_read)
  LOOP
    v_table := v_row.table_name;
    IF to_regclass('public.' || v_table) IS NULL THEN
      CONTINUE;
    END IF;

    v_read := v_row.read_perms;
    v_write := v_row.write_perms;
    v_insert := COALESCE(v_row.insert_perms, v_write);
    v_update := COALESCE(v_row.update_perms, v_write);
    v_delete := COALESCE(v_row.delete_perms, v_write);
    v_write_on_read := COALESCE(v_row.write_on_read, ARRAY[]::text[]);

    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', v_table);
    EXECUTE format('DROP POLICY IF EXISTS club_isolation ON %I', v_table);
    EXECUTE format('DROP POLICY IF EXISTS club_select ON %I', v_table);
    EXECUTE format('DROP POLICY IF EXISTS club_insert ON %I', v_table);
    EXECUTE format('DROP POLICY IF EXISTS club_update ON %I', v_table);
    EXECUTE format('DROP POLICY IF EXISTS club_delete ON %I', v_table);

    EXECUTE format(
      'CREATE POLICY club_select ON %I FOR SELECT TO authenticated USING (public.can_access_club(club_id) AND public.has_any_permission(%L::text[], %L))',
      v_table,
      v_read::text,
      'read'
    );
    EXECUTE format(
      'CREATE POLICY club_insert ON %I FOR INSERT TO authenticated WITH CHECK (public.can_access_club(club_id) AND (public.has_any_permission(%L::text[], %L) OR public.has_any_permission(%L::text[], %L)))',
      v_table,
      v_insert::text,
      'write',
      v_write_on_read::text,
      'read'
    );
    EXECUTE format(
      'CREATE POLICY club_update ON %I FOR UPDATE TO authenticated USING (public.can_access_club(club_id) AND (public.has_any_permission(%L::text[], %L) OR public.has_any_permission(%L::text[], %L))) WITH CHECK (public.can_access_club(club_id) AND (public.has_any_permission(%L::text[], %L) OR public.has_any_permission(%L::text[], %L)))',
      v_table,
      v_update::text,
      'write',
      v_write_on_read::text,
      'read',
      v_update::text,
      'write',
      v_write_on_read::text,
      'read'
    );
    EXECUTE format(
      'CREATE POLICY club_delete ON %I FOR DELETE TO authenticated USING (public.can_access_club(club_id) AND (public.has_any_permission(%L::text[], %L) OR public.has_any_permission(%L::text[], %L)))',
      v_table,
      v_delete::text,
      'write',
      v_write_on_read::text,
      'read'
    );
  END LOOP;
END $$;

-- Estas tablas las usa solo el service role. Sin política, authenticated no ve filas.
DO $$
DECLARE
  v_table text;
BEGIN
  FOREACH v_table IN ARRAY ARRAY[
    'payment_method_credentials',
    'mp_settlement_reports',
    'mp_settlement_rows',
    'mp_settlement_matches',
    'club_whatsapp_accounts',
    'club_whatsapp_settings',
    'whatsapp_cloud_events'
  ]
  LOOP
    IF to_regclass('public.' || v_table) IS NULL THEN
      CONTINUE;
    END IF;
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', v_table);
    EXECUTE format('DROP POLICY IF EXISTS club_isolation ON %I', v_table);
    EXECUTE format('DROP POLICY IF EXISTS club_select ON %I', v_table);
    EXECUTE format('DROP POLICY IF EXISTS club_insert ON %I', v_table);
    EXECUTE format('DROP POLICY IF EXISTS club_update ON %I', v_table);
    EXECUTE format('DROP POLICY IF EXISTS club_delete ON %I', v_table);
    EXECUTE format('REVOKE ALL ON TABLE %I FROM PUBLIC, anon, authenticated', v_table);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE %I TO service_role', v_table);
  END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';
