
-- These are trigger-only functions; Postgres does not require EXECUTE privilege
-- for trigger invocation, so revoking direct RPC-callable grants is safe and
-- closes the "callable via /rest/v1/rpc/..." exposure without affecting triggers.
REVOKE EXECUTE ON FUNCTION public.check_task_assignment_permission() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM anon, authenticated;

-- resolve_login_email already self-guards (returns NULL unless called as
-- service_role), but it is only meant to be used by the login-with-identifier
-- edge function via the service role, so remove the direct RPC surface too.
REVOKE EXECUTE ON FUNCTION public.resolve_login_email(text) FROM anon, authenticated;

-- NOTE: has_role() is intentionally left executable by anon/authenticated —
-- it is called from inside many RLS policy expressions, which are evaluated
-- as the connecting role, so revoking it would break RLS across the app.
