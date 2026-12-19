-- Automatically create in-app notifications for saved job-alert preferences.
create table if not exists public.tc_job_alert_deliveries (
  user_id uuid not null references auth.users(id) on delete cascade,
  job_id uuid not null references public.jobs(id) on delete cascade,
  delivered_at timestamptz not null default now(),
  primary key (user_id, job_id)
);
alter table public.tc_job_alert_deliveries enable row level security;
revoke all on table public.tc_job_alert_deliveries from public, anon, authenticated;

create or replace function public.tc_notify_matching_job_alerts()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status <> 'published' or new.category <> 'government' then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.status = 'published' then
    return new;
  end if;

  with matched as materialized (
    select p.user_id
    from public.tc_job_alert_preferences p
    where
      (
        nullif(btrim(p.state), '') is null
        or new.government_level = 'central'
        or (
          nullif(btrim(new.state), '') is not null
          and lower(btrim(p.state)) = lower(btrim(new.state))
        )
      )
      and (
        nullif(btrim(p.qualification), '') is null
        or (
          nullif(btrim(new.qualification), '') is not null
          and (
            lower(new.qualification) like '%' || lower(btrim(p.qualification)) || '%'
            or lower(btrim(p.qualification)) like '%' || lower(new.qualification) || '%'
          )
        )
      )
  ),
  newly_delivered as (
    insert into public.tc_job_alert_deliveries (user_id, job_id)
    select m.user_id, new.id
    from matched m
    on conflict (user_id, job_id) do nothing
    returning user_id
  )
  insert into public.notifications (user_id, title, body, target_url)
  select
    m.user_id,
    left('புதிய அரசு வேலை: ' || coalesce(new.title, 'அரசு வேலை அறிவிப்பு'), 120),
    left(
      concat_ws(' • ',
        nullif(new.organization, ''),
        nullif(new.state, ''),
        nullif(new.qualification, '')
      ),
      1000
    ),
    'https://tamilancareers.in/'
  from matched m
  inner join newly_delivered d on d.user_id = m.user_id;

  return new;
end;
$$;

revoke all on function public.tc_notify_matching_job_alerts() from public, anon, authenticated;

drop trigger if exists tc_jobs_notify_matching_alerts on public.jobs;
create trigger tc_jobs_notify_matching_alerts
after insert or update of status on public.jobs
for each row
execute function public.tc_notify_matching_job_alerts();
