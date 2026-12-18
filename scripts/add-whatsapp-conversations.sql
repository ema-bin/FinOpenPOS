-- WhatsApp — etapa 2: número central, contactos, contexto de conversación y complejo activo.
-- Correr en el SQL editor de Supabase después de scripts/add-whatsapp-cloud.sql.
-- Se puede correr más de una vez. No borra ni modifica datos existentes.
-- Todas las tablas nuevas son solo para service role (RLS sin políticas).

-- ---------------------------------------------------------------------------
-- Localidad del complejo (texto libre + provincia de la lista fija de la app).
-- ---------------------------------------------------------------------------
ALTER TABLE clubs ADD COLUMN IF NOT EXISTS city TEXT;
ALTER TABLE clubs ADD COLUMN IF NOT EXISTS province TEXT;

-- Clave de búsqueda: minúsculas, sin acentos ni signos, espacios simples.
-- Debe coincidir con normalizeSearchText() de src/lib/whatsapp-cloud/conversation/text.ts.
CREATE OR REPLACE FUNCTION public.wa_search_key(p_value text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT btrim(regexp_replace(
    lower(translate(
      coalesce(p_value, ''),
      'ÁÀÄÂÃáàäâãÉÈËÊéèëêÍÌÏÎíìïîÓÒÖÔÕóòöôõÚÙÜÛúùüûÑñÇç',
      'aaaaaaaaaaeeeeeeeeiiiiiiiioooooooooouuuuuuuunncc'
    )),
    '[^a-z0-9]+', ' ', 'g'
  ))
$$;

CREATE INDEX IF NOT EXISTS idx_clubs_city_search_key
  ON clubs (public.wa_search_key(city), public.wa_search_key(province));

-- ---------------------------------------------------------------------------
-- Configuración de WhatsApp por complejo. Sin fila = deshabilitado.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS club_whatsapp_settings (
  club_id BIGINT PRIMARY KEY REFERENCES clubs(id) ON DELETE CASCADE,
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  publicly_listed BOOLEAN NOT NULL DEFAULT FALSE,
  public_name TEXT,
  -- Código público estable para links y QR (no sensible).
  public_code TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT club_whatsapp_settings_public_code_key UNIQUE (public_code),
  CONSTRAINT club_whatsapp_settings_public_code_format CHECK (public_code ~ '^[A-Z0-9]{4,10}$')
);

-- ---------------------------------------------------------------------------
-- Contacto de WhatsApp a nivel plataforma (independiente de los complejos).
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS whatsapp_contacts (
  id BIGSERIAL PRIMARY KEY,
  -- Identificador del remitente que manda Meta. No siempre igual al teléfono.
  wa_id TEXT NOT NULL,
  -- Teléfono en E.164 cuando se puede derivar del wa_id.
  phone_e164 TEXT,
  -- Clave comparable con players.phone (ver src/lib/whatsapp-cloud/phone.ts).
  phone_key TEXT,
  profile_name TEXT,
  last_club_id BIGINT REFERENCES clubs(id) ON DELETE SET NULL,
  favorite_club_id BIGINT REFERENCES clubs(id) ON DELETE SET NULL,
  last_city TEXT,
  last_province TEXT,
  first_interaction_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_interaction_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- Solo mensajes entrantes del usuario: define la ventana de atención de 24 h.
  last_inbound_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT whatsapp_contacts_wa_id_key UNIQUE (wa_id)
);

CREATE INDEX IF NOT EXISTS idx_whatsapp_contacts_last_interaction
  ON whatsapp_contacts (last_interaction_at DESC);

-- Jugador resuelto para el contacto dentro de cada complejo.
-- player_id NULL no se guarda: si no hay coincidencia única, se borra la fila.
CREATE TABLE IF NOT EXISTS whatsapp_contact_players (
  id BIGSERIAL PRIMARY KEY,
  contact_id BIGINT NOT NULL REFERENCES whatsapp_contacts(id) ON DELETE CASCADE,
  club_id BIGINT NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  player_id BIGINT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  match_method TEXT NOT NULL DEFAULT 'phone',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT whatsapp_contact_players_contact_club_key UNIQUE (contact_id, club_id)
);

-- Contexto temporal de la conversación (uno por contacto).
CREATE TABLE IF NOT EXISTS whatsapp_conversations (
  id BIGSERIAL PRIMARY KEY,
  contact_id BIGINT NOT NULL REFERENCES whatsapp_contacts(id) ON DELETE CASCADE,
  state TEXT NOT NULL DEFAULT 'INITIAL',
  active_club_id BIGINT REFERENCES clubs(id) ON DELETE SET NULL,
  active_city TEXT,
  active_province TEXT,
  active_player_id BIGINT REFERENCES players(id) ON DELETE SET NULL,
  -- Datos temporales del paso actual (opciones ofrecidas, nonce, página).
  flow_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  -- Control de concurrencia optimista.
  version INTEGER NOT NULL DEFAULT 0,
  last_activity_at TIMESTAMPTZ,
  context_expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT whatsapp_conversations_contact_key UNIQUE (contact_id)
);

-- ---------------------------------------------------------------------------
-- Historial: se reutiliza whatsapp_cloud_events.
-- ---------------------------------------------------------------------------
ALTER TABLE whatsapp_cloud_events
  ADD COLUMN IF NOT EXISTS contact_id BIGINT REFERENCES whatsapp_contacts(id) ON DELETE SET NULL;
ALTER TABLE whatsapp_cloud_events ADD COLUMN IF NOT EXISTS message_text TEXT;

CREATE INDEX IF NOT EXISTS idx_whatsapp_cloud_events_contact_created
  ON whatsapp_cloud_events (contact_id, created_at DESC)
  WHERE contact_id IS NOT NULL;

-- Antes las filas sin club eran visibles para cualquier usuario logueado.
-- Con el número central, esas filas son mensajes de jugadores: solo service role.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'can_access_club'
  ) THEN
    EXECUTE 'DROP POLICY IF EXISTS club_isolation ON whatsapp_cloud_events';
    EXECUTE $policy$
      CREATE POLICY club_isolation ON whatsapp_cloud_events
        FOR ALL TO authenticated
        USING (public.can_access_club(club_id))
        WITH CHECK (public.can_access_club(club_id))
    $policy$;
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- Búsqueda de jugadores por teléfono: prefiltro por los últimos 6 dígitos.
-- La comparación exacta se hace en la app con libphonenumber.
-- ---------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_players_phone_last6
  ON players (right(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), 6));

CREATE OR REPLACE FUNCTION public.whatsapp_players_by_phone_suffix(p_suffix text)
RETURNS TABLE (
  id bigint,
  club_id bigint,
  first_name text,
  last_name text,
  phone text,
  status text
)
LANGUAGE sql
STABLE
AS $$
  SELECT p.id::bigint, p.club_id::bigint, p.first_name::text, p.last_name::text, p.phone::text, p.status::text
  FROM public.players p
  WHERE length(p_suffix) = 6
    AND right(regexp_replace(coalesce(p.phone, ''), '\D', '', 'g'), 6) = p_suffix
  LIMIT 200
$$;

-- ---------------------------------------------------------------------------
-- Directorio de complejos para el bot. Solo complejos activos y habilitados.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.whatsapp_directory_club(p_club_id bigint)
RETURNS TABLE (club_id bigint, name text, city text, province text, publicly_listed boolean)
LANGUAGE sql
STABLE
AS $$
  SELECT c.id, coalesce(nullif(btrim(s.public_name), ''), c.name)::text, c.city, c.province, s.publicly_listed
  FROM public.clubs c
  JOIN public.club_whatsapp_settings s ON s.club_id = c.id
  WHERE c.id = p_club_id AND c.is_active AND s.enabled
$$;

CREATE OR REPLACE FUNCTION public.whatsapp_directory_club_by_code(p_code text)
RETURNS TABLE (club_id bigint, name text, city text, province text, publicly_listed boolean)
LANGUAGE sql
STABLE
AS $$
  SELECT c.id, coalesce(nullif(btrim(s.public_name), ''), c.name)::text, c.city, c.province, s.publicly_listed
  FROM public.clubs c
  JOIN public.club_whatsapp_settings s ON s.club_id = c.id
  WHERE s.public_code = upper(btrim(p_code)) AND c.is_active AND s.enabled
$$;

CREATE OR REPLACE FUNCTION public.whatsapp_directory_localities(p_query text, p_limit integer)
RETURNS TABLE (city text, province text, club_count bigint, exact boolean)
LANGUAGE sql
STABLE
AS $$
  WITH q AS (SELECT public.wa_search_key(p_query) AS key)
  SELECT min(c.city), min(c.province), count(*),
         bool_or(public.wa_search_key(c.city) = q.key)
  FROM public.clubs c
  JOIN public.club_whatsapp_settings s ON s.club_id = c.id
  CROSS JOIN q
  WHERE c.is_active AND s.enabled AND s.publicly_listed
    AND length(q.key) >= 2
    AND c.city IS NOT NULL AND c.province IS NOT NULL
    AND (
      public.wa_search_key(c.city) = q.key
      OR public.wa_search_key(c.city) LIKE q.key || '%'
      OR public.wa_search_key(c.city) LIKE '% ' || q.key || '%'
    )
  GROUP BY public.wa_search_key(c.city), public.wa_search_key(c.province)
  ORDER BY bool_or(public.wa_search_key(c.city) = q.key) DESC, count(*) DESC, min(c.city)
  LIMIT greatest(1, least(coalesce(p_limit, 11), 50))
$$;

CREATE OR REPLACE FUNCTION public.whatsapp_directory_clubs_in_locality(
  p_city text,
  p_province text,
  p_limit integer,
  p_offset integer
)
RETURNS TABLE (club_id bigint, name text, city text, province text, publicly_listed boolean, total bigint)
LANGUAGE sql
STABLE
AS $$
  SELECT c.id, coalesce(nullif(btrim(s.public_name), ''), c.name)::text, c.city, c.province,
         s.publicly_listed, count(*) OVER ()
  FROM public.clubs c
  JOIN public.club_whatsapp_settings s ON s.club_id = c.id
  WHERE c.is_active AND s.enabled AND s.publicly_listed
    AND public.wa_search_key(c.city) = public.wa_search_key(p_city)
    AND public.wa_search_key(c.province) = public.wa_search_key(p_province)
  ORDER BY public.wa_search_key(coalesce(nullif(btrim(s.public_name), ''), c.name)), c.id
  LIMIT greatest(1, least(coalesce(p_limit, 10), 50))
  OFFSET greatest(0, coalesce(p_offset, 0))
$$;

CREATE OR REPLACE FUNCTION public.whatsapp_directory_search_clubs(p_query text, p_limit integer)
RETURNS TABLE (club_id bigint, name text, city text, province text, publicly_listed boolean)
LANGUAGE sql
STABLE
AS $$
  WITH q AS (SELECT public.wa_search_key(p_query) AS key)
  SELECT c.id, coalesce(nullif(btrim(s.public_name), ''), c.name)::text, c.city, c.province, s.publicly_listed
  FROM public.clubs c
  JOIN public.club_whatsapp_settings s ON s.club_id = c.id
  CROSS JOIN q
  WHERE c.is_active AND s.enabled AND s.publicly_listed
    AND length(q.key) >= 3
    AND public.wa_search_key(coalesce(nullif(btrim(s.public_name), ''), c.name)) LIKE '%' || q.key || '%'
  ORDER BY public.wa_search_key(coalesce(nullif(btrim(s.public_name), ''), c.name)), c.id
  LIMIT greatest(1, least(coalesce(p_limit, 11), 50))
$$;

-- Complejos públicos cuyo nombre completo aparece en el texto (palabras enteras).
CREATE OR REPLACE FUNCTION public.whatsapp_directory_mentioned_clubs(p_text text, p_limit integer)
RETURNS TABLE (club_id bigint, name text, city text, province text, publicly_listed boolean)
LANGUAGE sql
STABLE
AS $$
  WITH q AS (SELECT ' ' || public.wa_search_key(p_text) || ' ' AS padded)
  SELECT c.id, coalesce(nullif(btrim(s.public_name), ''), c.name)::text, c.city, c.province, s.publicly_listed
  FROM public.clubs c
  JOIN public.club_whatsapp_settings s ON s.club_id = c.id
  CROSS JOIN q
  WHERE c.is_active AND s.enabled AND s.publicly_listed
    AND length(public.wa_search_key(coalesce(nullif(btrim(s.public_name), ''), c.name))) >= 4
    AND q.padded LIKE '% ' || public.wa_search_key(coalesce(nullif(btrim(s.public_name), ''), c.name)) || ' %'
  ORDER BY c.id
  LIMIT greatest(1, least(coalesce(p_limit, 5), 20))
$$;

-- ---------------------------------------------------------------------------
-- Alta/actualización atómica del contacto (evita duplicados ante reintentos o
-- mensajes simultáneos). last_inbound_at nunca retrocede.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.whatsapp_touch_contact(
  p_wa_id text,
  p_phone_e164 text,
  p_phone_key text,
  p_profile_name text,
  p_inbound_at timestamptz
)
RETURNS SETOF public.whatsapp_contacts
LANGUAGE sql
VOLATILE
AS $$
  INSERT INTO public.whatsapp_contacts AS c (
    wa_id, phone_e164, phone_key, profile_name,
    first_interaction_at, last_interaction_at, last_inbound_at
  )
  VALUES (
    p_wa_id, p_phone_e164, p_phone_key, nullif(btrim(p_profile_name), ''),
    now(), now(), p_inbound_at
  )
  ON CONFLICT (wa_id) DO UPDATE SET
    phone_e164 = coalesce(EXCLUDED.phone_e164, c.phone_e164),
    phone_key = coalesce(EXCLUDED.phone_key, c.phone_key),
    profile_name = coalesce(EXCLUDED.profile_name, c.profile_name),
    last_interaction_at = greatest(c.last_interaction_at, now()),
    last_inbound_at = CASE
      WHEN EXCLUDED.last_inbound_at IS NULL THEN c.last_inbound_at
      WHEN c.last_inbound_at IS NULL THEN EXCLUDED.last_inbound_at
      ELSE greatest(c.last_inbound_at, EXCLUDED.last_inbound_at)
    END,
    updated_at = now()
  RETURNING c.*
$$;

-- ---------------------------------------------------------------------------
-- Permisos: solo service role (el webhook y las APIs del servidor).
-- ---------------------------------------------------------------------------
ALTER TABLE club_whatsapp_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE whatsapp_contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE whatsapp_contact_players ENABLE ROW LEVEL SECURITY;
ALTER TABLE whatsapp_conversations ENABLE ROW LEVEL SECURITY;

GRANT ALL ON TABLE club_whatsapp_settings, whatsapp_contacts, whatsapp_contact_players, whatsapp_conversations
  TO service_role;
GRANT USAGE, SELECT ON SEQUENCE whatsapp_contacts_id_seq, whatsapp_contact_players_id_seq, whatsapp_conversations_id_seq
  TO service_role;

DO $$
DECLARE
  v_fn text;
BEGIN
  FOREACH v_fn IN ARRAY ARRAY[
    'public.whatsapp_players_by_phone_suffix(text)',
    'public.whatsapp_directory_club(bigint)',
    'public.whatsapp_directory_club_by_code(text)',
    'public.whatsapp_directory_localities(text, integer)',
    'public.whatsapp_directory_clubs_in_locality(text, text, integer, integer)',
    'public.whatsapp_directory_search_clubs(text, integer)',
    'public.whatsapp_directory_mentioned_clubs(text, integer)',
    'public.whatsapp_touch_contact(text, text, text, text, timestamptz)'
  ] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', v_fn);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', v_fn);
  END LOOP;
END $$;
