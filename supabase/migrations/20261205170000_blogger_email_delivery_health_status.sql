create or replace function public.get_blogger_email_delivery_status()
returns jsonb
language plpgsql
security definer
set search_path = public, private, pg_temp
as $function$
declare
  v_worker record;
  v_response record;
  v_provider_status text := 'unknown';
begin
  if not private.is_super_admin() then
    raise exception 'Super Admin access required' using errcode = '42501';
  end if;

  select active, schedule into v_worker
  from cron.job
  where jobname = 'tc-notification-email-dispatch'
  order by jobid desc
  limit 1;

  select status_code, content, created into v_response
  from net._http_response
  where content ilike '%provider_not_configured%'
     or content ilike '%"status":"processed"%'
  order by created desc
  limit 1;

  if found then
    if v_response.content ilike '%provider_not_configured%' then
      v_provider_status := 'not_configured';
    elsif v_response.status_code between 200 and 299
       and v_response.content ilike '%"status":"processed"%' then
      v_provider_status := 'ready';
    end if;
  end if;

  return jsonb_build_object(
    'worker_active', coalesce(v_worker.active, false),
    'schedule', v_worker.schedule,
    'provider_status', v_provider_status,
    'last_check_at', v_response.created,
    'last_http_status', v_response.status_code
  );
end;
$function$;

revoke all on function public.get_blogger_email_delivery_status() from public, anon;
grant execute on function public.get_blogger_email_delivery_status() to authenticated;
