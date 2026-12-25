-- This helper only evaluates authenticated role assignments. Anonymous callers
-- have no user id and receive false; they do not need direct RPC execution.
-- Keep authenticated execution for existing application-side role checks.
REVOKE EXECUTE ON FUNCTION public.tc_can_manage_job(text) FROM anon;
