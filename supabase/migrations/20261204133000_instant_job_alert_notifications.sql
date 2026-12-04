-- Create in-app notifications for saved instant job alerts when new jobs are published.
-- Daily and weekly alert digests are intentionally not dispatched by this trigger.

alter table public.tc_notifications
  drop constraint if exists tc_notifications_notification_type_check;
alter table public.tc_notifications
  add constraint tc_notifications_notification_type_check
  check (notification_type = any (array[
    'application_status','interview_invitation','interview_response',
    'interview_reminder','interview_reschedule','system','job_alert'
  ]::text[]));

alter table public.tc_notifications
  add column if not exists related_job_id uuid,
  add column if not exists related_job_table text;

create unique index if not exists tc_notifications_unique_job_alert
  on public.tc_notifications (user_id, related_job_table, related_job_id)
  where notification_type = 'job_alert'
    and related_job_id is not null
    and related_job_table is not null;

create or replace function private.tc_notify_matching_job_alerts()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
declare
  job jsonb := to_jsonb(new);
  job_id uuid;
  job_title text;
  job_description text;
  job_location text;
  job_category text;
  job_search text;
  job_salary numeric;
  job_status text;
  job_published_at timestamptz;
  job_source text := tg_argv[0];
  alert record;
  matched boolean;
  alert_text text;
  location_match boolean;
  category_match boolean;
begin
  job_id := nullif(job->>'id','')::uuid;
  job_title := coalesce(nullif(job->>'job_title',''), 'New job opportunity');
  job_description := left(coalesce(job->>'description',''), 1200);
  job_location := concat_ws(', ',
    nullif(job->>'location',''),
    nullif(job->>'state_name',''),
    nullif(job->>'country_name','')
  );
  job_category := coalesce(nullif(job->>'job_category',''),
    nullif(job->>'government_category',''),
    nullif(job->>'job_sector',''),
    nullif(job->>'department_name',''), '');
  job_search := lower(concat_ws(' ', job_title, job_description, job_location, job_category,
    coalesce(job->>'education_level',''), coalesce(job->>'employer_name','')));
  job_salary := nullif(job->>'salary_min','')::numeric;
  job_status := coalesce(job->>'status','');
  job_published_at := nullif(job->>'published_at','')::timestamptz;

  if job_id is null or job_status <> 'published' then return new; end if;
  if tg_op = 'UPDATE' and coalesce(to_jsonb(old)->>'status','') = 'published' then return new; end if;
  if job_published_at is null then return new; end if;

  for alert in
    select a.user_id, a.search_keywords, a.location_preferences,
           a.category_preferences, a.minimum_salary, a.salary_currency
    from public.job_alerts a
    where a.is_active = true and a.frequency = 'instant'
  loop
    matched := true;

    if nullif(btrim(coalesce(alert.search_keywords,'')), '') is not null then
      matched := exists (
        select 1 from regexp_split_to_table(lower(alert.search_keywords), E'[,;\\n]+') keyword
        where length(btrim(keyword)) > 0 and job_search like '%' || btrim(keyword) || '%'
      );
    end if;

    if matched and jsonb_typeof(alert.location_preferences) = 'array'
       and jsonb_array_length(alert.location_preferences) > 0 then
      location_match := exists (
        select 1 from jsonb_array_elements_text(alert.location_preferences) pref
        where length(btrim(pref)) > 0 and lower(job_location) like '%' || lower(btrim(pref)) || '%'
      );
      matched := location_match;
    end if;

    if matched and jsonb_typeof(alert.category_preferences) = 'array'
       and jsonb_array_length(alert.category_preferences) > 0 then
      category_match := exists (
        select 1 from jsonb_array_elements_text(alert.category_preferences) pref
        where length(btrim(pref)) > 0 and lower(job_category) like '%' || lower(btrim(pref)) || '%'
      );
      matched := category_match;
    end if;

    if matched and alert.minimum_salary is not null then
      matched := job_salary is not null and job_salary >= alert.minimum_salary
        and (alert.salary_currency is null
          or upper(coalesce(job->>'salary_currency','')) = upper(alert.salary_currency));
    end if;

    if matched then
      alert_text := 'A new job matching your saved alert has been published.';
      if job_location <> '' then alert_text := alert_text || E'\\nLocation: ' || left(job_location,240); end if;
      if job_description <> '' then alert_text := alert_text || E'\\n' || left(job_description,1200); end if;
      alert_text := alert_text || E'\\nOpen TAMILAN CAREERS to view the job details.';

      insert into public.tc_notifications
        (user_id, notification_type, title, body, related_job_id, related_job_table)
      values
        (alert.user_id, 'job_alert', left(job_title,180), left(alert_text,4000), job_id, job_source)
      on conflict (user_id, related_job_table, related_job_id)
        where notification_type = 'job_alert' and related_job_id is not null and related_job_table is not null
      do nothing;
    end if;
  end loop;
  return new;
end;
$$;

revoke all on function private.tc_notify_matching_job_alerts() from public, anon, authenticated;

drop trigger if exists tc_job_alerts_after_publish on public.government_jobs;
create trigger tc_job_alerts_after_publish after insert or update of status on public.government_jobs
for each row execute function private.tc_notify_matching_job_alerts('government_jobs');

drop trigger if exists tc_job_alerts_after_publish on public.private_jobs;
create trigger tc_job_alerts_after_publish after insert or update of status on public.private_jobs
for each row execute function private.tc_notify_matching_job_alerts('private_jobs');

drop trigger if exists tc_job_alerts_after_publish on public.international_jobs;
create trigger tc_job_alerts_after_publish after insert or update of status on public.international_jobs
for each row execute function private.tc_notify_matching_job_alerts('international_jobs');
