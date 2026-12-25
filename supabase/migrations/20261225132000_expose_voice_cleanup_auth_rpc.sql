-- The cleanup Edge Function calls the public Data API RPC. Keep the token
-- comparison implementation private, but expose a narrow boolean wrapper.
CREATE OR REPLACE FUNCTION public.tc_voice_cleanup_authorized(p_token text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT private.tc_voice_cleanup_authorized(p_token);
$function$;

REVOKE ALL ON FUNCTION public.tc_voice_cleanup_authorized(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.tc_voice_cleanup_authorized(text) TO anon, authenticated, service_role;
