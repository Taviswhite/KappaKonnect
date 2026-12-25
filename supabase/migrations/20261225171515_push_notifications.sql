-- Phone notifications: every row added to notifications is also pushed to the
-- devices its owner turned them on for.

-- Keys and the shared secret for the send-push function. No client can read it.
CREATE TABLE public.push_config (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  function_url text NOT NULL,
  hook_secret text NOT NULL DEFAULT replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  vapid_public text,
  vapid_private text
);
ALTER TABLE public.push_config ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.push_config FROM PUBLIC, anon, authenticated;
GRANT SELECT, UPDATE ON public.push_config TO service_role;
INSERT INTO public.push_config (function_url) VALUES ('https://tlvtqddkoqljabjvythl.supabase.co/functions/v1/send-push');

CREATE FUNCTION public.get_push_public_key()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT vapid_public FROM public.push_config $$;

-- The server posts to this address, so it may only be a browser's push service.
ALTER TABLE public.push_subscriptions ADD CONSTRAINT push_endpoint_is_push_service CHECK (char_length(endpoint) <= 2000 AND endpoint ~
  '^https://(fcm\.googleapis\.com|[a-z0-9.-]+\.push\.apple\.com|[a-z0-9.-]+\.push\.services\.mozilla\.com|[a-z0-9.-]+\.notify\.windows\.com)/');
REVOKE INSERT, UPDATE ON public.push_subscriptions FROM anon, authenticated;

CREATE FUNCTION public.save_push_subscription(_endpoint text, _p256dh text, _auth text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE _me uuid := auth.uid();
BEGIN
  IF _me IS NULL THEN RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501'; END IF;
  -- A device belongs to whoever is signed in on it now.
  DELETE FROM public.push_subscriptions WHERE endpoint = _endpoint AND user_id <> _me;
  INSERT INTO public.push_subscriptions (user_id, endpoint, p256dh, auth) VALUES (_me, _endpoint, _p256dh, _auth)
  ON CONFLICT (user_id, endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth;
  DELETE FROM public.push_subscriptions WHERE id IN (
    SELECT id FROM public.push_subscriptions WHERE user_id = _me ORDER BY created_at DESC OFFSET 10);
END $$;

CREATE FUNCTION public.push_new_notifications()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE _ids uuid[]; _c public.push_config;
BEGIN
  SELECT array_agg(n.id) INTO _ids FROM added n WHERE EXISTS (SELECT 1 FROM public.push_subscriptions s WHERE s.user_id = n.user_id);
  SELECT * INTO _c FROM public.push_config;
  IF _ids IS NULL OR _c.vapid_public IS NULL OR to_regnamespace('net') IS NULL THEN RETURN NULL; END IF;
  EXECUTE 'SELECT net.http_post(url := $1, body := $2, headers := $3)' USING _c.function_url,
    jsonb_build_object('ids', to_jsonb(_ids)), jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', _c.hook_secret);
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  -- A delivery problem must never undo the thing people are being told about.
  RAISE WARNING 'push not queued: %', SQLERRM;
  RETURN NULL;
END $$;
CREATE TRIGGER push_new_notifications AFTER INSERT ON public.notifications
  REFERENCING NEW TABLE AS added FOR EACH STATEMENT EXECUTE FUNCTION public.push_new_notifications();

-- Events and tasks notified nobody until now.
CREATE FUNCTION public.notify_event_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE _title text; _zone text;
BEGIN
  IF NEW.start_time < now() THEN RETURN NULL; END IF;
  IF TG_OP = 'INSERT' THEN _title := 'New event: ';
  ELSIF NEW.status = 'cancelled' AND OLD.status <> 'cancelled' THEN _title := 'Cancelled: ';
  ELSIF NEW.status = 'scheduled' AND NEW.start_time <> OLD.start_time THEN _title := 'New time: ';
  ELSE RETURN NULL; END IF;
  SELECT coalesce(NEW.timezone, c.timezone) INTO _zone FROM public.chapters c WHERE c.id = NEW.chapter_id;
  INSERT INTO public.notifications (user_id, title, message, type, link, created_by)
  SELECT m.user_id, left(_title || NEW.title, 200),
    to_char(NEW.start_time AT TIME ZONE _zone, 'Dy, Mon FMDD at FMHH12:MI AM') || coalesce(', ' || nullif(btrim(NEW.location), ''), ''),
    'event', '/events/' || NEW.id, auth.uid()
  FROM public.chapter_memberships m
  WHERE m.chapter_id = NEW.chapter_id AND m.status = 'active' AND m.user_id IS DISTINCT FROM auth.uid()
    AND (NEW.audience = 'all' OR public.expected_at(m.user_id, m.role, NEW.audience, NEW.committee_id));
  RETURN NULL;
END $$;
CREATE TRIGGER notify_event_change AFTER INSERT OR UPDATE OF status, start_time ON public.events
  FOR EACH ROW EXECUTE FUNCTION public.notify_event_change();

CREATE FUNCTION public.notify_task_assigned()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.assigned_to IS NULL OR NEW.assigned_to IS NOT DISTINCT FROM auth.uid() OR NEW.status = 'completed' THEN RETURN NULL; END IF;
  IF TG_OP = 'UPDATE' AND NEW.assigned_to IS NOT DISTINCT FROM OLD.assigned_to THEN RETURN NULL; END IF;
  INSERT INTO public.notifications (user_id, title, message, type, link, created_by)
  VALUES (NEW.assigned_to, 'New task', left(NEW.title, 500), 'task', '/tasks', auth.uid());
  RETURN NULL;
END $$;
CREATE TRIGGER notify_task_assigned AFTER INSERT OR UPDATE OF assigned_to ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION public.notify_task_assigned();

REVOKE ALL ON FUNCTION public.get_push_public_key(), public.save_push_subscription(text, text, text), public.push_new_notifications(),
  public.notify_event_change(), public.notify_task_assigned() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_push_public_key(), public.save_push_subscription(text, text, text) TO authenticated;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pg_net') THEN CREATE EXTENSION IF NOT EXISTS pg_net; END IF;
END $$;
