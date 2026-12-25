-- These two scheduled jobs referenced functions that do not exist in this
-- project and were generating repeated failed executions.
-- Keep the jobs disabled until their implementations are added and tested.
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT jobid
    FROM cron.job
    WHERE jobname IN ('tc-call-limit-enforcement', 'tc-interview-reminders-15m')
  LOOP
    PERFORM cron.unschedule(r.jobid);
  END LOOP;
END $$;
