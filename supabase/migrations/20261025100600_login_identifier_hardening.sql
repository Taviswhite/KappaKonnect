-- SEC-6: username/phone login support objects.
--
-- login_attempt_audit exists live but was never created by any migration.
-- It is written and read only by the login-with-identifier edge function using
-- the service role, so RLS stays enabled with no policies (deny-all for API
-- roles) and table privileges are revoked from anon/authenticated.

CREATE TABLE IF NOT EXISTS public.login_attempt_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  identifier_hash text NOT NULL,
  success boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.login_attempt_audit ADD COLUMN IF NOT EXISTS ip_hash text;
ALTER TABLE public.login_attempt_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.login_attempt_audit FROM anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.login_attempt_audit TO service_role;

COMMENT ON TABLE public.login_attempt_audit IS
  'Service-role only (login-with-identifier edge function). RLS enabled with no policies by design. Stores SHA-256 hashes, never raw identifiers or IPs.';

CREATE INDEX IF NOT EXISTS login_attempt_audit_identifier_recent_idx
  ON public.login_attempt_audit (identifier_hash, created_at DESC);
CREATE INDEX IF NOT EXISTS login_attempt_audit_ip_recent_idx
  ON public.login_attempt_audit (ip_hash, created_at DESC)
  WHERE ip_hash IS NOT NULL;

-- Resolve a username or phone number to an email for the service role.
-- Exact, case-insensitive matching only (no LIKE/ILIKE, so % and _ are
-- literal). If more than one profile matches, nothing is returned rather than
-- logging into an arbitrary account.
CREATE OR REPLACE FUNCTION public.resolve_login_email(_identifier text)
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  _input text := btrim(COALESCE(_identifier, ''));
  _digits text;
  _emails text[];
BEGIN
  IF current_setting('role', true) IS DISTINCT FROM 'service_role'
     AND COALESCE(auth.role(), '') IS DISTINCT FROM 'service_role' THEN
    RETURN NULL;
  END IF;

  IF _input = '' OR char_length(_input) > 254 THEN
    RETURN NULL;
  END IF;

  IF position('@' in _input) > 0 THEN
    RETURN lower(_input);
  END IF;

  _digits := regexp_replace(_input, '[^0-9]', '', 'g');

  -- Treat the input as a phone number only if it is mostly digits.
  IF char_length(_digits) >= 10 AND _input ~ '^[0-9()+.\- ]+$' THEN
    SELECT array_agg(DISTINCT p.email) INTO _emails
    FROM public.profiles p
    WHERE p.phone IS NOT NULL
      AND (
        regexp_replace(p.phone, '[^0-9]', '', 'g') = _digits
        OR (
          char_length(regexp_replace(p.phone, '[^0-9]', '', 'g')) >= 10
          AND right(regexp_replace(p.phone, '[^0-9]', '', 'g'), 10) = right(_digits, 10)
        )
      );
    IF array_length(_emails, 1) = 1 THEN
      RETURN _emails[1];
    END IF;
    RETURN NULL;
  END IF;

  SELECT array_agg(DISTINCT p.email) INTO _emails
  FROM public.profiles p
  WHERE lower(btrim(p.full_name)) = lower(_input);

  IF array_length(_emails, 1) = 1 THEN
    RETURN _emails[1];
  END IF;
  RETURN NULL;
END;
$function$;

REVOKE ALL ON FUNCTION public.resolve_login_email(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_login_email(text) TO service_role;

-- Old attempt rows are only useful for the 15-minute rate-limit window plus a
-- short investigation buffer. The edge function calls this opportunistically.
CREATE OR REPLACE FUNCTION public.prune_login_attempt_audit(_older_than interval DEFAULT interval '30 days')
RETURNS integer
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  WITH d AS (
    DELETE FROM public.login_attempt_audit WHERE created_at < now() - _older_than RETURNING 1
  )
  SELECT count(*)::integer FROM d
$$;
REVOKE ALL ON FUNCTION public.prune_login_attempt_audit(interval) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prune_login_attempt_audit(interval) TO service_role;
