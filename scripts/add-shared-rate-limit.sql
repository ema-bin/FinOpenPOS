-- Rate limiting compartido entre instancias de Vercel.
-- Se puede correr más de una vez. Solo el service role ejecuta la función.
-- Hasta aplicarlo, la app sigue limitando en memoria de cada instancia.

CREATE TABLE IF NOT EXISTS public.rate_limit_buckets (
  key text PRIMARY KEY,
  hit_count integer NOT NULL,
  reset_at timestamptz NOT NULL
);

ALTER TABLE public.rate_limit_buckets ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.rate_limit_buckets FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.rate_limit_buckets TO service_role;

CREATE OR REPLACE FUNCTION public.take_rate_limit(
  p_key text,
  p_limit integer,
  p_window_ms integer
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := clock_timestamp();
  v_count integer;
BEGIN
  IF p_key IS NULL OR length(p_key) = 0 OR p_limit IS NULL OR p_limit < 1
     OR p_window_ms IS NULL OR p_window_ms < 1 THEN
    RETURN false;
  END IF;

  INSERT INTO public.rate_limit_buckets AS b (key, hit_count, reset_at)
  VALUES (
    p_key,
    1,
    v_now + make_interval(secs => p_window_ms / 1000.0)
  )
  ON CONFLICT (key) DO UPDATE
    SET
      hit_count = CASE
        WHEN public.rate_limit_buckets.reset_at <= v_now THEN 1
        ELSE public.rate_limit_buckets.hit_count + 1
      END,
      reset_at = CASE
        WHEN public.rate_limit_buckets.reset_at <= v_now
          THEN v_now + make_interval(secs => p_window_ms / 1000.0)
        ELSE public.rate_limit_buckets.reset_at
      END
  RETURNING hit_count INTO v_count;

  RETURN v_count <= p_limit;
END;
$$;

REVOKE ALL ON FUNCTION public.take_rate_limit(text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.take_rate_limit(text, integer, integer) TO service_role;

NOTIFY pgrst, 'reload schema';
