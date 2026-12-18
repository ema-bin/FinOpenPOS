-- Dos alcances de administrador de plataforma.
-- full: complejos, solicitudes y WhatsApp (el valor de las filas que ya existen).
-- whatsapp: solo el número central y las conversaciones.
-- Correr después de scripts/add-club-alta.sql.
-- Después, cada administrador tiene que volver a iniciar sesión.

ALTER TABLE public.platform_admins
    ADD COLUMN IF NOT EXISTS scope TEXT NOT NULL DEFAULT 'full';

ALTER TABLE public.platform_admins
    DROP CONSTRAINT IF EXISTS platform_admins_scope_check;

ALTER TABLE public.platform_admins
    ADD CONSTRAINT platform_admins_scope_check CHECK (scope IN ('full', 'whatsapp'));

-- El alcance de WhatsApp no entra a un complejo aunque tenga uno elegido.
CREATE OR REPLACE FUNCTION public.actor_club_id()
RETURNS bigint
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_context bigint;
BEGIN
    SELECT active_club_id INTO v_context
    FROM public.platform_admins
    WHERE user_id = auth.uid() AND scope = 'full';

    IF FOUND AND v_context IS NOT NULL THEN
        RETURN v_context;
    END IF;

    RETURN (SELECT club_id FROM public.user_roles WHERE user_id = auth.uid());
END;
$$;

CREATE OR REPLACE FUNCTION public.custom_access_token_hook(event JSONB)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    claims      JSONB := event->'claims';
    v_user_id   UUID := (event->>'user_id')::UUID;
    v_role_id   BIGINT;
    v_is_system BOOLEAN;
    v_club_id   BIGINT;
    v_scope     TEXT;
    v_context   BIGINT;
    v_write     TEXT[];
    v_read      TEXT[];
BEGIN
    SELECT ur.club_id, r.id, r.is_system
    INTO v_club_id, v_role_id, v_is_system
    FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
    WHERE ur.user_id = v_user_id;

    SELECT scope, active_club_id
    INTO v_scope, v_context
    FROM public.platform_admins
    WHERE user_id = v_user_id;

    IF v_scope = 'full' AND v_context IS NOT NULL THEN
        v_club_id := v_context;
        v_is_system := TRUE;
    END IF;

    claims := jsonb_set(claims, '{app_club_id}', COALESCE(to_jsonb(v_club_id), 'null'::JSONB));
    claims := jsonb_set(claims, '{app_is_platform}', to_jsonb(v_scope IS NOT NULL));
    claims := jsonb_set(claims, '{app_platform_scope}', COALESCE(to_jsonb(v_scope), 'null'::JSONB));

    IF v_role_id IS NULL AND NOT (v_scope = 'full' AND v_context IS NOT NULL) THEN
        claims := jsonb_set(claims, '{app_role_id}', 'null'::JSONB);
        claims := jsonb_set(claims, '{app_is_system}', 'false'::JSONB);
        claims := jsonb_set(claims, '{app_permissions}', '[]'::JSONB);
        claims := jsonb_set(claims, '{app_read_permissions}', '[]'::JSONB);
    ELSIF v_role_id IS NULL THEN
        claims := jsonb_set(claims, '{app_role_id}', 'null'::JSONB);
        claims := jsonb_set(claims, '{app_is_system}', 'true'::JSONB);
        claims := jsonb_set(claims, '{app_permissions}', '[]'::JSONB);
        claims := jsonb_set(claims, '{app_read_permissions}', '[]'::JSONB);
    ELSE
        SELECT
            COALESCE(array_agg(permission) FILTER (WHERE access = 'write'), '{}'),
            COALESCE(array_agg(permission) FILTER (WHERE access = 'read'), '{}')
        INTO v_write, v_read
        FROM public.role_permissions
        WHERE role_id = v_role_id;

        claims := jsonb_set(claims, '{app_role_id}', to_jsonb(v_role_id));
        claims := jsonb_set(claims, '{app_is_system}', to_jsonb(COALESCE(v_is_system, FALSE)));
        claims := jsonb_set(claims, '{app_permissions}', to_jsonb(v_write));
        claims := jsonb_set(claims, '{app_read_permissions}', to_jsonb(v_read));
    END IF;

    RETURN jsonb_set(event, '{claims}', claims);
END;
$$;

-- Para dejar a un usuario solo en WhatsApp (reemplazá el email):
-- INSERT INTO public.platform_admins (user_id, scope)
-- SELECT id, 'whatsapp' FROM auth.users WHERE email = 'persona@ejemplo.com'
-- ON CONFLICT (user_id) DO UPDATE SET scope = 'whatsapp';
