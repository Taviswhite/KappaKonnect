
-- Grants made to PUBLIC (the pseudo-role) are inherited by anon/authenticated
-- regardless of per-role revokes. Revoke from PUBLIC too, then re-grant
-- has_role to anon/authenticated specifically since RLS policies need it.
REVOKE EXECUTE ON FUNCTION public.check_task_assignment_permission() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.resolve_login_email(text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.create_demo_profile(text, text, text, integer, text, public.app_role, integer) FROM PUBLIC;

REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO anon, authenticated;
