-- Require an AAL2 Super Admin session before exposing admin-only summaries
-- or private translation audit snapshots through SECURITY DEFINER RPCs.

create or replace function public.get_blogger_admin_summary()
returns jsonb
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_roles jsonb;
  v_result jsonb;
begin
  if not private.is_super_admin() then
    raise exception 'Super Admin access required' using errcode = '42501';
  end if;
  perform private.require_super_admin_mfa();

  select coalesce(jsonb_object_agg(role, role_count), '{}'::jsonb)
    into v_roles
  from (
    select role, count(*)::integer as role_count
    from public.user_roles
    group by role
  ) role_counts;

  select jsonb_build_object(
    'email_enabled_users', (select count(*)::integer from public.tc_email_notification_preferences where email_enabled = true),
    'notifications', (select count(*)::integer from public.tc_notifications),
    'deliveries_sent', (select count(*)::integer from public.tc_notification_email_deliveries where delivery_status = 'sent'),
    'deliveries_failed', (select count(*)::integer from public.tc_notification_email_deliveries where delivery_status = 'failed'),
    'deliveries_sending', (select count(*)::integer from public.tc_notification_email_deliveries where delivery_status = 'sending'),
    'roles', v_roles
  ) into v_result;

  return v_result;
end;
$$;

create or replace function public.get_blogger_email_delivery_status()
returns jsonb
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_worker record;
  v_response record;
  v_provider_status text := 'unknown';
begin
  if not private.is_super_admin() then
    raise exception 'Super Admin access required' using errcode = '42501';
  end if;
  perform private.require_super_admin_mfa();

  select active, schedule
    into v_worker
  from cron.job
  where jobname = 'tc-notification-email-dispatch'
  order by jobid desc
  limit 1;

  select status_code, content, created
    into v_response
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
$$;

create or replace function public.tc_admin_list_translation_audit(
  p_table text default null,
  p_job_id uuid default null,
  p_limit integer default 100
)
returns table(
  id bigint,
  translation_table text,
  translation_id uuid,
  job_id uuid,
  action text,
  actor_id uuid,
  old_status text,
  new_status text,
  source_snapshot jsonb,
  translated_content jsonb,
  recorded_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not private.is_super_admin() then
    raise exception 'Super Admin permission is required to view translation audit history.'
      using errcode = '42501';
  end if;
  perform private.require_super_admin_mfa();

  if p_table is not null
     and p_table not in ('government_job_translations','private_job_translations') then
    raise exception 'Invalid translation table filter.';
  end if;

  return query
  select a.id,a.translation_table,a.translation_id,a.job_id,a.action,a.actor_id,
         a.old_status,a.new_status,a.source_snapshot,a.translated_content,a.recorded_at
  from private.translation_review_audit a
  where (p_table is null or a.translation_table = p_table)
    and (p_job_id is null or a.job_id = p_job_id)
  order by a.recorded_at desc, a.id desc
  limit greatest(1,least(coalesce(p_limit,100),500));
end;
$$;
