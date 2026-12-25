-- The cleanup Edge Function currently has no backing chat-message table
-- in this project. Pause the failing five-minute job until that feature schema
-- is installed; remove the temporary public auth wrapper as it is not needed.
DO $$
DECLARE v_job_id bigint;
BEGIN
  SELECT jobid INTO v_job_id
  FROM cron.job
  WHERE jobname = 'tc-chat-expired-message-cleanup'
  LIMIT 1;

  IF v_job_id IS NOT NULL THEN
    PERFORM cron.alter_job(v_job_id, active := false);
  END IF;
END;
$$;

DROP FUNCTION IF EXISTS public.tc_voice_cleanup_authorized(text);
