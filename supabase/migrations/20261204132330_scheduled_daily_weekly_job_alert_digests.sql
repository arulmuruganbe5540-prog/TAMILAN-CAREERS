create or replace function private.tc_generate_scheduled_job_alerts(p_frequency text)
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
declare
  alert record;
  job jsonb;
  jobs jsonb;
  table_name text;
  since_at timestamptz;
  job_location text;
  job_category text;
  job_search text;
  job_salary numeric;
  matched boolean;
  match_count integer;
  titles text[];
  body_text text;
  processed integer := 0;
begin
  if p_frequency not in ('daily','weekly') then
    raise exception 'Unsupported job alert frequency';
  end if;

  for alert in
    select a.id, a.user_id, a.search_keywords, a.location_preferences,
           a.category_preferences, a.minimum_salary, a.salary_currency,
           a.last_checked_at
    from public.job_alerts a
    where a.is_active = true and a.frequency = p_frequency
    order by a.user_id, a.created_at
  loop
    since_at := coalesce(alert.last_checked_at,
      now() - case when p_frequency = 'weekly' then interval '7 days' else interval '1 day' end);
    match_count := 0;
    titles := array[]::text[];

    foreach table_name in array array['government_jobs','private_jobs','international_jobs'] loop
      execute format(
        'select coalesce(jsonb_agg(to_jsonb(j)), ''[]''::jsonb)
         from public.%I j
         where j.status = ''published'' and j.published_at is not null and j.published_at > $1',
        table_name
      ) into jobs using since_at;

      for job in select value from jsonb_array_elements(jobs) as x(value) loop
        job_location := concat_ws(', ',
          nullif(job->>'location',''), nullif(job->>'state_name',''), nullif(job->>'country_name',''));
        job_category := lower(concat_ws(' ',
          nullif(job->>'job_category',''), nullif(job->>'government_category',''),
          nullif(job->>'job_sector',''), nullif(job->>'department_name',''),
          coalesce(job->>'qualification_tags','')));
        job_search := lower(concat_ws(' ',
          coalesce(job->>'job_title',''), coalesce(job->>'description',''),
          job_location, job_category, coalesce(job->>'education_level',''),
          coalesce(job->>'employer_name','')));
        matched := true;

        if nullif(btrim(coalesce(alert.search_keywords,'')), '') is not null then
          matched := exists (
            select 1
            from regexp_split_to_table(lower(alert.search_keywords), E'[,;\\n]+') as k(keyword)
            where length(btrim(k.keyword)) > 0
              and job_search like '%' || btrim(k.keyword) || '%'
          );
        end if;

        if matched and jsonb_typeof(alert.location_preferences) = 'array'
           and jsonb_array_length(alert.location_preferences) > 0 then
          matched := exists (
            select 1 from jsonb_array_elements_text(alert.location_preferences) as p(pref)
            where length(btrim(p.pref)) > 0
              and lower(job_location) like '%' || lower(btrim(p.pref)) || '%'
          );
        end if;

        if matched and jsonb_typeof(alert.category_preferences) = 'array'
           and jsonb_array_length(alert.category_preferences) > 0 then
          matched := exists (
            select 1 from jsonb_array_elements_text(alert.category_preferences) as p(pref)
            where length(btrim(p.pref)) > 0
              and job_category like '%' || lower(btrim(p.pref)) || '%'
          );
        end if;

        if matched and alert.minimum_salary is not null then
          job_salary := nullif(job->>'salary_min','')::numeric;
          matched := job_salary is not null and job_salary >= alert.minimum_salary
            and (alert.salary_currency is null or
              upper(btrim(coalesce(job->>'salary_currency',''))) = upper(btrim(alert.salary_currency)));
        end if;

        if matched then
          match_count := match_count + 1;
          if cardinality(titles) < 12 then
            titles := array_append(titles, left(coalesce(job->>'job_title','New job'),100));
          end if;
        end if;
      end loop;
    end loop;

    if match_count > 0 then
      body_text := format('Your %s saved job alert found %s new matching job(s):',
        p_frequency, match_count);
      body_text := body_text || chr(10) || array_to_string(titles, chr(10));
      if match_count > cardinality(titles) then
        body_text := body_text || chr(10) || '…and ' ||
          (match_count - cardinality(titles))::text || ' more. Open TAMILAN CAREERS to view all matches.';
      else
        body_text := body_text || chr(10) || 'Open TAMILAN CAREERS to view job details.';
      end if;
      insert into public.tc_notifications(user_id,notification_type,title,body)
      values (alert.user_id,'job_alert',
        left(format('%s Job Alert: %s new match(es)',initcap(p_frequency),match_count),180),
        left(body_text,4000));
    end if;

    update public.job_alerts
      set last_checked_at = now(), updated_at = now()
      where id = alert.id;
    processed := processed + 1;
  end loop;
  return processed;
end;
$$;

revoke all on function private.tc_generate_scheduled_job_alerts(text) from public, anon, authenticated;

do $$
declare r record;
begin
  for r in select jobid from cron.job where jobname in ('tc-daily-job-alert-digest','tc-weekly-job-alert-digest')
  loop
    perform cron.unschedule(r.jobid);
  end loop;
end $$;

select cron.schedule(
  'tc-daily-job-alert-digest',
  '30 3 * * *',
  $$select private.tc_generate_scheduled_job_alerts('daily');$$
);
select cron.schedule(
  'tc-weekly-job-alert-digest',
  '45 3 * * 1',
  $$select private.tc_generate_scheduled_job_alerts('weekly');$$
);