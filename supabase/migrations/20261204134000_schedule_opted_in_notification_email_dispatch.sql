do $$
declare r record;
begin
  for r in select jobid from cron.job where jobname = 'tc-notification-email-dispatch'
  loop
    perform cron.unschedule(r.jobid);
  end loop;
end $$;

select cron.schedule(
  'tc-notification-email-dispatch',
  '*/5 * * * *',
  $$
    WITH auth AS (
      SELECT floor(extract(epoch FROM now()))::bigint::text AS ts,
             (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name='job_source_scan_hmac' LIMIT 1) AS secret
    )
    SELECT net.http_post(
      url := 'https://qkmljuuusfjowexvybvy.supabase.co/functions/v1/send-notification-email',
      headers := jsonb_build_object(
        'Content-Type','application/json',
        'x-cron-timestamp',ts,
        'x-cron-signature',encode(extensions.hmac(convert_to(ts,'UTF8'),convert_to(secret,'UTF8'),'sha256'),'hex')
      ),
      body := '{"mode":"batch"}'::jsonb,
      timeout_milliseconds := 120000
    ) AS request_id
    FROM auth;
  $$
);