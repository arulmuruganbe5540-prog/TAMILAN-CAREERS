-- Community voice-note expiry cleanup.
-- Prerequisites: pg_cron, pg_net, Supabase Vault are enabled and the following
-- Vault secrets have been provisioned without committing their values:
--   tc_voice_cleanup_project_url
--   tc_voice_cleanup_publishable_key
--   tc_voice_cleanup_token

create or replace function private.tc_voice_cleanup_authorized(p_token text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    p_token is not null
    and p_token <> ''
    and exists (
      select 1
      from vault.decrypted_secrets s
      where s.name = 'tc_voice_cleanup_token'
        and s.decrypted_secret = p_token
    ),
    false
  );
$$;

revoke all on function private.tc_voice_cleanup_authorized(text) from public;
grant usage on schema private to anon;
grant execute on function private.tc_voice_cleanup_authorized(text) to anon;

create or replace function public.tc_voice_cleanup_authorized(p_token text)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select private.tc_voice_cleanup_authorized(p_token);
$$;

revoke all on function public.tc_voice_cleanup_authorized(text) from public;
grant execute on function public.tc_voice_cleanup_authorized(text) to anon;

-- The worker uses a service client to remove Storage objects and expired rows.
grant select, delete on table public.tc_chat_messages to service_role;

do $$
declare
  v_job_id bigint;
begin
  select jobid into v_job_id
  from cron.job
  where jobname = 'tc-chat-expired-message-cleanup';

  if v_job_id is not null then
    perform cron.unschedule(v_job_id);
  end if;

  perform cron.schedule(
    'tc-chat-expired-message-cleanup',
    '*/5 * * * *',
    $job$
      select net.http_post(
        url := (select decrypted_secret from vault.decrypted_secrets where name = 'tc_voice_cleanup_project_url')
               || '/functions/v1/tc-chat-voice-cleanup',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'apikey', (select decrypted_secret from vault.decrypted_secrets where name = 'tc_voice_cleanup_publishable_key'),
          'x-cleanup-token', (select decrypted_secret from vault.decrypted_secrets where name = 'tc_voice_cleanup_token')
        ),
        body := jsonb_build_object('triggered_at', now()),
        timeout_milliseconds := 10000
      );
    $job$
  );
end;
$$;