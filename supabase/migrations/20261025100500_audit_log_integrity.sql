-- FUNC-5: audit log integrity.
--
-- * Every row records where it came from: 'client' (inserted through the API
--   by a signed-in user, i.e. self-reported) or 'system' (written by a trusted
--   database trigger or the service role).
-- * Client inserts cannot choose their actor, their timestamp, or claim to be
--   'system': a BEFORE INSERT trigger overwrites those fields.
-- * Role grants/changes/revocations are recorded by a trigger on user_roles, so
--   that trail no longer depends on the browser remembering to log.
-- * Audit rows are append-only for API roles.

ALTER TABLE public.audit_log
  ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'client';

ALTER TABLE public.audit_log DROP CONSTRAINT IF EXISTS audit_log_source_check;
ALTER TABLE public.audit_log
  ADD CONSTRAINT audit_log_source_check CHECK (source IN ('client', 'system'));

CREATE OR REPLACE FUNCTION public.audit_log_enforce_client_fields()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  -- current_user is the API role for direct client inserts; inside the
  -- SECURITY DEFINER trigger below (or for the service role) it is not.
  IF current_user IN ('authenticated', 'anon') THEN
    NEW.user_id := auth.uid();
    NEW.source := 'client';
    NEW.created_at := now();
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.audit_log_enforce_client_fields() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS audit_log_enforce_client_fields ON public.audit_log;
CREATE TRIGGER audit_log_enforce_client_fields
  BEFORE INSERT ON public.audit_log
  FOR EACH ROW EXECUTE FUNCTION public.audit_log_enforce_client_fields();

CREATE OR REPLACE FUNCTION public.audit_user_roles_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.audit_log (user_id, action_type, target_type, target_id, details, source)
    VALUES (auth.uid(), 'role_granted', 'user_roles', NEW.user_id::text,
            jsonb_build_object('role', NEW.role), 'system');
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.role IS DISTINCT FROM OLD.role OR NEW.user_id IS DISTINCT FROM OLD.user_id THEN
      INSERT INTO public.audit_log (user_id, action_type, target_type, target_id, details, source)
      VALUES (auth.uid(), 'role_changed', 'user_roles', NEW.user_id::text,
              jsonb_build_object('role', NEW.role, 'previous_role', OLD.role), 'system');
    END IF;
    RETURN NEW;
  ELSE
    INSERT INTO public.audit_log (user_id, action_type, target_type, target_id, details, source)
    VALUES (auth.uid(), 'role_revoked', 'user_roles', OLD.user_id::text,
            jsonb_build_object('role', OLD.role), 'system');
    RETURN OLD;
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.audit_user_roles_change() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS audit_user_roles_change ON public.user_roles;
CREATE TRIGGER audit_user_roles_change
  AFTER INSERT OR UPDATE OR DELETE ON public.user_roles
  FOR EACH ROW EXECUTE FUNCTION public.audit_user_roles_change();

REVOKE UPDATE, DELETE, TRUNCATE ON public.audit_log FROM anon, authenticated;
