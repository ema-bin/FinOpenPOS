-- Guarda un reporte de liquidación y sus movimientos en una sola operación.
-- Correr después de scripts/add-mp-settlement-rows.sql. Se puede correr más de una vez.
-- No borra reportes ni filas. Si las filas fallan, el encabezado tampoco queda.

CREATE OR REPLACE FUNCTION public.save_mp_settlement_report(
    p_club_id bigint,
    p_payment_method_id bigint,
    p_user_uid uuid,
    p_mp_report_id text,
    p_file_name text,
    p_begin_date timestamptz,
    p_end_date timestamptz,
    p_created_from text,
    p_rows jsonb
) RETURNS jsonb
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
    v_report_id bigint;
    v_inserted int;
    v_total int;
BEGIN
    INSERT INTO mp_settlement_reports (
        club_id,
        payment_method_id,
        mp_report_id,
        file_name,
        begin_date,
        end_date,
        created_from,
        user_uid
    )
    VALUES (
        p_club_id,
        p_payment_method_id,
        p_mp_report_id,
        p_file_name,
        p_begin_date,
        p_end_date,
        p_created_from,
        p_user_uid
    )
    ON CONFLICT (club_id, payment_method_id, file_name) DO NOTHING
    RETURNING id INTO v_report_id;

    IF v_report_id IS NULL THEN
        RETURN jsonb_build_object('duplicate', true);
    END IF;

    v_total := COALESCE(jsonb_array_length(COALESCE(p_rows, '[]'::jsonb)), 0);

    WITH written AS (
        INSERT INTO mp_settlement_rows (
            club_id,
            payment_method_id,
            report_id,
            source_id,
            payment_method_type,
            transaction_type,
            transaction_amount,
            transaction_date,
            fee_amount,
            settlement_date,
            real_amount,
            taxes_amount,
            business_unit,
            sub_unit,
            money_release_date,
            row_fingerprint,
            payload
        )
        SELECT
            p_club_id,
            p_payment_method_id,
            v_report_id,
            source_id,
            payment_method_type,
            transaction_type,
            transaction_amount,
            transaction_date,
            fee_amount,
            settlement_date,
            real_amount,
            taxes_amount,
            business_unit,
            sub_unit,
            money_release_date,
            row_fingerprint,
            COALESCE(payload, '{}'::jsonb)
        FROM jsonb_to_recordset(COALESCE(p_rows, '[]'::jsonb)) AS r(
            source_id text,
            payment_method_type text,
            transaction_type text,
            transaction_amount numeric,
            transaction_date timestamptz,
            fee_amount numeric,
            settlement_date timestamptz,
            real_amount numeric,
            taxes_amount numeric,
            business_unit text,
            sub_unit text,
            money_release_date timestamptz,
            row_fingerprint text,
            payload jsonb
        )
        ON CONFLICT (club_id, payment_method_id, row_fingerprint) DO NOTHING
        RETURNING 1
    )
    SELECT COUNT(*)::int INTO v_inserted FROM written;

    RETURN jsonb_build_object(
        'report_id', v_report_id,
        'inserted', v_inserted,
        'skipped', GREATEST(v_total - v_inserted, 0)
    );
END;
$$;

REVOKE ALL ON FUNCTION public.save_mp_settlement_report(bigint, bigint, uuid, text, text, timestamptz, timestamptz, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_mp_settlement_report(bigint, bigint, uuid, text, text, timestamptz, timestamptz, text, jsonb) TO service_role;
