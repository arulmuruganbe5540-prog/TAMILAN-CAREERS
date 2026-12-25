-- Avoid a no-op Edge Function invocation every five minutes while the
-- Resend provider and its email preference/delivery schema are not configured.
DO $$
DECLARE v_job_id bigint;
BEGIN
  SELECT jobid INTO v_job_id
  FROM cron.job
  WHERE jobname = 'tc-notification-email-dispatch'
  LIMIT 1;

  IF v_job_id IS NOT NULL THEN
    PERFORM cron.alter_job(v_job_id, active := false);
  END IF;
END;
$$;
