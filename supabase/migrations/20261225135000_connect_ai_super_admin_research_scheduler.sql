-- A separate, opt-in scheduler for the new AI Super Admin deep-research
-- workflow. Existing Government/Private/International scan and publish jobs
-- are not changed. The tick is cheap while disabled and only enqueues research
-- during the two configured IST windows.
CREATE OR REPLACE FUNCTION private.tc_ai_super_admin_scheduler_tick()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_schedule jsonb;
  v_now timestamp without time zone := pg_catalog.now() AT TIME ZONE 'Asia/Kolkata';
  v_morning time;
  v_evening time;
  v_duration integer := 60;
  v_window text;
  v_global boolean;
  v_enabled_categories integer;
  v_secret text;
  v_timestamp text;
  v_request_id bigint;
BEGIN
  IF NOT pg_catalog.pg_try_advisory_xact_lock(pg_catalog.hashtext('tc_ai_super_admin_scheduler_tick')) THEN
    RETURN pg_catalog.jsonb_build_object('ok', true, 'skipped', 'already_running');
  END IF;

  SELECT value INTO v_schedule
  FROM public.site_settings
  WHERE key = 'ai_super_admin_schedule';

  IF COALESCE((v_schedule->>'enabled')::boolean, false) IS NOT TRUE THEN
    RETURN pg_catalog.jsonb_build_object('ok', true, 'skipped', 'disabled');
  END IF;

  IF COALESCE(v_schedule->>'morning', '') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' THEN
    v_morning := (v_schedule->>'morning')::time;
  ELSE
    v_morning := time '08:00';
  END IF;

  IF COALESCE(v_schedule->>'evening', '') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' THEN
    v_evening := (v_schedule->>'evening')::time;
  ELSE
    v_evening := time '20:00';
  END IF;

  IF COALESCE(v_schedule->>'duration', '') ~ '^[0-9]{1,3}$' THEN
    v_duration := LEAST(120, GREATEST(10, (v_schedule->>'duration')::integer));
  END IF;

  IF v_now >= (v_now::date + v_morning)
     AND v_now < (v_now::date + v_morning + pg_catalog.make_interval(mins => v_duration)) THEN
    v_window := 'morning';
  ELSIF v_now >= (v_now::date + v_evening)
     AND v_now < (v_now::date + v_evening + pg_catalog.make_interval(mins => v_duration)) THEN
    v_window := 'evening';
  ELSE
    RETURN pg_catalog.jsonb_build_object('ok', true, 'skipped', 'outside_schedule');
  END IF;

  SELECT enabled INTO v_global
  FROM public.mangai_control_modules
  WHERE module_key = 'global_automation';

  IF v_global IS DISTINCT FROM true THEN
    RETURN pg_catalog.jsonb_build_object('ok', true, 'skipped', 'global_automation_disabled');
  END IF;

  SELECT count(*) INTO v_enabled_categories
  FROM public.mangai_control_modules
  WHERE module_key IN ('government_jobs','private_jobs','international_jobs')
    AND enabled IS TRUE;

  IF v_enabled_categories = 0 THEN
    RETURN pg_catalog.jsonb_build_object('ok', true, 'skipped', 'all_categories_disabled');
  END IF;

  SELECT decrypted_secret INTO v_secret
  FROM vault.decrypted_secrets
  WHERE name = 'job_source_scan_hmac'
  LIMIT 1;

  IF v_secret IS NULL OR pg_catalog.length(v_secret) < 32 THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'skipped', 'scheduler_hmac_missing');
  END IF;

  v_timestamp := pg_catalog.floor(pg_catalog.extract(epoch FROM pg_catalog.clock_timestamp()))::bigint::text;

  SELECT net.http_post(
    url := 'https://qkmljuuusfjowexvybvy.supabase.co/functions/v1/research-pending-job-candidates',
    headers := pg_catalog.jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-timestamp', v_timestamp,
      'x-cron-signature', pg_catalog.encode(
        extensions.hmac(pg_catalog.convert_to(v_timestamp, 'UTF8'), pg_catalog.convert_to(v_secret, 'UTF8'), 'sha256'),
        'hex'
      )
    ),
    body := pg_catalog.jsonb_build_object('per_category', 1),
    timeout_milliseconds := 120000
  ) INTO v_request_id;

  RETURN pg_catalog.jsonb_build_object(
    'ok', v_request_id IS NOT NULL,
    'queued', v_request_id IS NOT NULL,
    'request_id', v_request_id,
    'window', v_window,
    'per_category', 1
  );
END;
$function$;

REVOKE ALL ON FUNCTION private.tc_ai_super_admin_scheduler_tick() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.tc_ai_super_admin_scheduler_tick() TO postgres, service_role;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'ai-super-admin-research-scheduler-tick') THEN
    PERFORM cron.schedule(
      'ai-super-admin-research-scheduler-tick',
      '*/10 * * * *',
      'SELECT private.tc_ai_super_admin_scheduler_tick();'
    );
  END IF;
END;
$$;
