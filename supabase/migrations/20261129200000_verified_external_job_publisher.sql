-- Atomic, idempotent publisher for manually verified employer-career candidates.
-- Branch-only: do not apply to production without explicit owner approval.
create or replace function private.tc_publish_verified_external_job_candidate(p_candidate_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_candidate public.external_job_candidates%rowtype;
  v_source public.external_job_sources%rowtype;
  v_verification jsonb;
  v_analysis jsonb;
  v_fields jsonb;
  v_ai jsonb;
  v_market text;
  v_title text;
  v_company text;
  v_description text;
  v_location text;
  v_country text;
  v_apply_url text;
  v_source_host text;
  v_notice_host text;
  v_apply_host text;
  v_deadline_text text;
  v_posted_text text;
  v_deadline_date date;
  v_posted_date date;
  v_deadline timestamptz;
  v_employment text;
  v_salary_period text;
  v_slug text;
  v_code text;
  v_job_id uuid;
  v_table text;
  v_publication jsonb;
begin
  if coalesce(auth.jwt()->>'role', '') <> 'service_role' then
    raise exception 'Only the trusted publisher service may publish verified external jobs';
  end if;

  select * into v_candidate
  from public.external_job_candidates
  where id = p_candidate_id
  for update;

  if not found then
    raise exception 'External job candidate not found';
  end if;

  if v_candidate.status = 'published' then
    v_publication := coalesce(v_candidate.verification, '{}'::jsonb)->'publication';
    return jsonb_build_object(
      'success', true,
      'idempotent', true,
      'candidate_id', p_candidate_id,
      'job_id', v_publication->>'job_id',
      'table', v_publication->>'table',
      'status', 'published'
    );
  end if;

  if v_candidate.status <> 'verified' then
    raise exception 'Only manually verified candidates can be published';
  end if;

  select * into v_source
  from public.external_job_sources
  where id = v_candidate.source_id
    and enabled = true;

  if not found then
    raise exception 'Registered employer source is missing or disabled';
  end if;

  if v_source.source_type = 'india_company'
     and lower(btrim(coalesce(v_source.country, ''))) in ('india', 'in') then
    v_market := 'indian_private';
    v_country := 'India';
    v_table := 'private_jobs';
  elsif v_source.source_type = 'foreign_company'
        and lower(btrim(coalesce(v_source.country, ''))) not in ('', 'india', 'in') then
    v_market := 'international';
    v_country := btrim(coalesce(v_candidate.verification #>> '{analysis,fields,country_name}', ''));
    v_table := 'international_jobs';
    if v_country = '' or lower(v_country) = 'india' then
      raise exception 'International destination country must be explicitly confirmed';
    end if;
  else
    raise exception 'Only registered Indian or international employer career sites can auto-publish';
  end if;

  if not exists (
    select 1 from public.mangai_control_modules
    where module_key = 'global_automation' and enabled is true
  ) or not exists (
    select 1 from public.mangai_control_modules
    where module_key = case when v_market = 'indian_private' then 'private_jobs' else 'international_jobs' end
      and enabled is true
  ) then
    raise exception 'The matching Private or International automation module is paused or unavailable';
  end if;

  if v_candidate.source_type is distinct from v_source.source_type then
    raise exception 'Candidate market does not match its registered employer source';
  end if;

  v_verification := coalesce(v_candidate.verification, '{}'::jsonb);
  v_analysis := coalesce(v_verification->'analysis', '{}'::jsonb);
  v_fields := coalesce(v_analysis->'fields', '{}'::jsonb);
  v_ai := coalesce(v_analysis->'ai_review', '{}'::jsonb);

  v_title := btrim(coalesce(v_fields->>'title', ''));
  v_company := btrim(coalesce(v_fields->>'company', ''));
  v_description := btrim(coalesce(v_fields->>'description', ''));
  v_location := btrim(coalesce(v_fields->>'location', ''));
  v_apply_url := btrim(coalesce(v_fields->>'application_url', ''));

  if v_title = '' or v_company = '' or v_location = '' or length(v_description) < 40 then
    raise exception 'Verified job title, employer, location and a meaningful description are required';
  end if;

  if v_candidate.official_url !~* '^https://' or v_source.base_url !~* '^https://' or v_apply_url !~* '^https://' then
    raise exception 'Official source, job page and Apply URL must all use HTTPS';
  end if;

  v_source_host := lower(substring(v_source.base_url from '^https://([^/:?#]+)'));
  v_notice_host := lower(substring(v_candidate.official_url from '^https://([^/:?#]+)'));
  v_apply_host := lower(substring(v_apply_url from '^https://([^/:?#]+)'));

  if coalesce(v_source_host, '') = ''
     or coalesce(v_notice_host, '') = ''
     or not (v_notice_host = v_source_host or right(v_notice_host, length(v_source_host) + 1) = '.' || v_source_host) then
    raise exception 'Original job page is not on the registered employer source domain';
  end if;

  if coalesce(v_apply_host, '') = '' then
    raise exception 'Official Apply URL host could not be verified';
  end if;
  if not (v_apply_host = v_source_host or right(v_apply_host, length(v_source_host) + 1) = '.' || v_source_host)
     and coalesce((v_verification->>'apply_url_host_verified')::boolean, false) is not true then
    raise exception 'External Apply host requires explicit Super Admin confirmation';
  end if;

  if coalesce((v_analysis->>'structured')::boolean, false) is not true
     and coalesce((v_fields->>'structured_jobposting_found')::boolean, false) is not true then
    raise exception 'Structured JobPosting evidence is required';
  end if;
  if coalesce((v_analysis->>'expired')::boolean, false) is true
     or v_analysis->>'status' = 'expired_candidate' then
    raise exception 'Expired jobs cannot be published';
  end if;
  if v_ai->>'status' is distinct from 'completed'
     or v_ai->>'authenticity_risk' is distinct from 'Low' then
    raise exception 'Independent authenticity review must be completed with Low risk';
  end if;

  if v_candidate.reviewed_by is null
     or v_verification->>'verified_by' is distinct from v_candidate.reviewed_by::text
     or nullif(v_verification->>'verified_at', '') is null then
    raise exception 'Verified reviewer audit metadata is missing or inconsistent';
  end if;

  if coalesce((v_verification->>'source_identity_verified')::boolean, false) is not true
     or coalesce((v_verification->>'original_job_page_opened')::boolean, false) is not true
     or coalesce((v_verification->>'employer_identity_verified')::boolean, false) is not true
     or coalesce((v_verification->>'job_facts_verified')::boolean, false) is not true
     or coalesce((v_verification->>'eligibility_verified')::boolean, false) is not true
     or coalesce((v_verification->>'dates_verified')::boolean, false) is not true
     or coalesce((v_verification->>'official_apply_url_verified')::boolean, false) is not true
     or coalesce((v_verification->>'duplicate_checked')::boolean, false) is not true
     or coalesce((v_verification->>'authenticity_confirmed')::boolean, false) is not true
     or coalesce((v_verification->>'duplicate_status'), '') <> 'new_candidate' then
    raise exception 'All manual verification and duplicate-clearance checks are required';
  end if;

  if v_market = 'indian_private' and lower(btrim(coalesce(v_fields->>'country_name', ''))) <> 'india' then
    raise exception 'Indian Private job country must be India';
  end if;

  v_deadline_text := btrim(coalesce(v_fields->>'valid_through', ''));
  if v_deadline_text !~ '^\d{4}-\d{2}-\d{2}$' then
    raise exception 'A verified ISO application closing date is required';
  end if;
  v_deadline_date := v_deadline_text::date;
  if to_char(v_deadline_date, 'YYYY-MM-DD') <> v_deadline_text or v_deadline_date <= current_date then
    raise exception 'Application deadline is invalid or has passed';
  end if;
  v_deadline := (v_deadline_date + time '23:59:59') at time zone 'UTC';

  v_posted_text := btrim(coalesce(v_fields->>'date_posted', ''));
  if v_posted_text <> '' then
    if v_posted_text !~ '^\d{4}-\d{2}-\d{2}$' then
      raise exception 'Posting date must use YYYY-MM-DD';
    end if;
    v_posted_date := v_posted_text::date;
    if to_char(v_posted_date, 'YYYY-MM-DD') <> v_posted_text or v_posted_date > current_date then
      raise exception 'Posting date is invalid or in the future';
    end if;
  end if;

  if exists (
    select 1 from public.private_jobs j
    where lower(coalesce(j.official_website_url, '')) = lower(v_candidate.official_url)
       or lower(coalesce(j.application_url, '')) = lower(v_apply_url)
       or (lower(btrim(coalesce(j.job_title, ''))) = lower(v_title)
           and lower(btrim(coalesce(j.employer_name, ''))) = lower(v_company))
  ) or exists (
    select 1 from public.international_jobs j
    where lower(coalesce(j.official_website_url, '')) = lower(v_candidate.official_url)
       or lower(coalesce(j.application_url, '')) = lower(v_apply_url)
       or (lower(btrim(coalesce(j.job_title, ''))) = lower(v_title)
           and lower(btrim(coalesce(j.employer_name, ''))) = lower(v_company))
  ) then
    raise exception 'A matching job already exists in the Private or International jobs tables';
  end if;

  v_slug := trim(both '-' from regexp_replace(lower(v_title), '[^a-z0-9]+', '-', 'g'));
  if v_slug = '' then v_slug := 'verified-job'; end if;
  v_slug := left(v_slug, 90) || '-' || left(replace(p_candidate_id::text, '-', ''), 10);
  v_code := 'TCX-' || upper(left(replace(p_candidate_id::text, '-', ''), 16));

  v_employment := case
    when lower(coalesce(v_fields->>'employment_type', '')) like '%full%' then 'full_time'
    when lower(coalesce(v_fields->>'employment_type', '')) like '%part%' then 'part_time'
    when lower(coalesce(v_fields->>'employment_type', '')) like '%contract%' then 'contract'
    when lower(coalesce(v_fields->>'employment_type', '')) like '%temporary%' then 'temporary'
    when lower(coalesce(v_fields->>'employment_type', '')) like '%intern%' then 'internship'
    when lower(coalesce(v_fields->>'employment_type', '')) like '%freelance%' then 'freelance'
    else null
  end;
  v_salary_period := case
    when lower(coalesce(v_fields->>'salary_period', '')) in ('hourly','daily','monthly','yearly')
      then lower(v_fields->>'salary_period')
    else null
  end;

  if v_market = 'indian_private' then
    insert into public.private_jobs (
      id, job_title, job_slug, job_code, description, employment_type,
      salary_min, salary_max, salary_currency, salary_period, vacancies,
      application_url, application_deadline, status, published_at, created_by,
      updated_at, location, education_level, required_skills, employer_name,
      official_website_url, recruitment_authority, notification_date,
      country_name, is_admin_managed, qualification_tags, how_to_apply,
      additional_info
    ) values (
      gen_random_uuid(), v_title, v_slug, v_code,
      regexp_replace(v_description, '<[^>]*>', ' ', 'g'),
      v_employment,
      case when coalesce(v_fields->>'salary_min','') ~ '^\d+(\.\d+)?$' then (v_fields->>'salary_min')::numeric else null end,
      case when coalesce(v_fields->>'salary_max','') ~ '^\d+(\.\d+)?$' then (v_fields->>'salary_max')::numeric else null end,
      nullif(left(upper(coalesce(v_fields->>'salary_currency','')),3),''),
      v_salary_period,
      case when coalesce(v_fields->>'vacancies','') ~ '^\d+$' then (v_fields->>'vacancies')::integer else null end,
      v_apply_url, v_deadline, 'published', now(), v_candidate.reviewed_by,
      now(), v_location, nullif(v_fields->>'education',''),
      nullif(v_fields->>'skills',''), v_company, v_candidate.official_url,
      v_company, v_posted_date, 'India', true,
      case when jsonb_typeof(v_fields->'qualification_tags') = 'array' then v_fields->'qualification_tags' else '[]'::jsonb end,
      'Apply through the employer official application page.',
      'Verified from registered employer source: ' || v_source.source_name
    ) returning id into v_job_id;
  else
    insert into public.international_jobs (
      id, job_title, job_slug, job_code, description, employment_type,
      salary_min, salary_max, salary_currency, salary_period, vacancies,
      application_url, application_deadline, status, published_at, created_by,
      updated_at, location, education_level, required_skills, employer_name,
      official_website_url, recruitment_authority, notification_date,
      country_name, is_admin_managed, qualification_tags, how_to_apply,
      additional_info, job_sector, country_code, visa_type, work_permit,
      visa_sponsorship_available, relocation_support, language_requirements,
      visa_notes, experience_requirement
    ) values (
      gen_random_uuid(), v_title, v_slug, v_code,
      regexp_replace(v_description, '<[^>]*>', ' ', 'g'),
      v_employment,
      case when coalesce(v_fields->>'salary_min','') ~ '^\d+(\.\d+)?$' then (v_fields->>'salary_min')::numeric else null end,
      case when coalesce(v_fields->>'salary_max','') ~ '^\d+(\.\d+)?$' then (v_fields->>'salary_max')::numeric else null end,
      nullif(left(upper(coalesce(v_fields->>'salary_currency','')),3),''),
      v_salary_period,
      case when coalesce(v_fields->>'vacancies','') ~ '^\d+$' then (v_fields->>'vacancies')::integer else null end,
      v_apply_url, v_deadline, 'published', now(), v_candidate.reviewed_by,
      now(), v_location, nullif(v_fields->>'education',''),
      nullif(v_fields->>'skills',''), v_company, v_candidate.official_url,
      v_company, v_posted_date, v_country, true,
      case when jsonb_typeof(v_fields->'qualification_tags') = 'array' then v_fields->'qualification_tags' else '[]'::jsonb end,
      'Apply through the employer official application page.',
      'Verified from registered employer source: ' || v_source.source_name,
      'private', nullif(v_fields->>'country_code',''),
      nullif(v_fields->>'visa_type',''), nullif(v_fields->>'work_permit',''),
      coalesce((v_fields->>'visa_sponsorship_available')::boolean, false),
      coalesce((v_fields->>'relocation_support')::boolean, false),
      nullif(v_fields->>'language_requirements',''),
      nullif(v_fields->>'visa_notes',''), nullif(v_fields->>'experience','')
    ) returning id into v_job_id;
  end if;

  v_publication := jsonb_build_object(
    'job_id', v_job_id,
    'table', v_table,
    'market', v_market,
    'published_at', now(),
    'publisher_version', 1
  );
  v_verification := jsonb_set(v_verification, '{analysis,publication_allowed}', 'true'::jsonb, true);
  v_verification := jsonb_set(v_verification, '{publication}', v_publication, true);

  update public.external_job_candidates
  set status = 'published',
      verification = v_verification,
      updated_at = now()
  where id = p_candidate_id;

  return jsonb_build_object(
    'success', true,
    'idempotent', false,
    'candidate_id', p_candidate_id,
    'job_id', v_job_id,
    'table', v_table,
    'market', v_market,
    'status', 'published'
  );
end;
$function$;

revoke all on function private.tc_publish_verified_external_job_candidate(uuid) from public, anon, authenticated;
grant usage on schema private to service_role;
grant execute on function private.tc_publish_verified_external_job_candidate(uuid) to service_role;

-- PostgREST exposes public by default. This invoker wrapper is callable only by
-- service_role; the privileged implementation remains in the private schema.
create or replace function public.tc_publish_verified_external_job_candidate(p_candidate_id uuid)
returns jsonb
language sql
security invoker
set search_path = ''
as $function$
  select private.tc_publish_verified_external_job_candidate(p_candidate_id);
$function$;

revoke all on function public.tc_publish_verified_external_job_candidate(uuid) from public, anon, authenticated;
grant execute on function public.tc_publish_verified_external_job_candidate(uuid) to service_role;

-- Durable keyset cursor for the External (Indian Private + International) publisher.
-- Kept in this not-yet-released publisher migration so the cursor schema and RPCs
-- are installed atomically with the publisher that consumes them.
create table if not exists private.external_job_publisher_state (
  id smallint primary key default 1 check (id = 1),
  cursor_reviewed_at timestamptz,
  cursor_candidate_id uuid,
  version bigint not null default 0,
  updated_at timestamptz not null default now(),
  check ((cursor_reviewed_at is null) = (cursor_candidate_id is null))
);

alter table private.external_job_publisher_state enable row level security;
revoke all on private.external_job_publisher_state from public, anon, authenticated;
grant select, update on private.external_job_publisher_state to service_role;
insert into private.external_job_publisher_state(id)
values (1)
on conflict (id) do nothing;

-- Include null reviewed_at rows deterministically at the start of each cycle.
create index if not exists external_job_candidates_verified_queue_cursor_idx
  on public.external_job_candidates (
    (coalesce(reviewed_at, '-infinity'::timestamptz)),
    id
  )
  where status = 'verified';

create or replace function public.tc_get_external_job_publisher_cursor()
returns table(cursor_reviewed_at timestamptz, cursor_candidate_id uuid, version bigint)
language sql
security invoker
set search_path = ''
as $function$
  select s.cursor_reviewed_at, s.cursor_candidate_id, s.version
  from private.external_job_publisher_state s
  where s.id = 1;
$function$;

create or replace function public.tc_get_external_job_candidate_queue_page(
  p_after_reviewed_at timestamptz default null,
  p_after_candidate_id uuid default null,
  p_page_size integer default 500
)
returns setof public.external_job_candidates
language sql
security invoker
set search_path = ''
stable
as $function$
  select c.*
  from public.external_job_candidates c
  where c.status = 'verified'
    and (
      (p_after_reviewed_at is null and p_after_candidate_id is null)
      or (
        coalesce(c.reviewed_at, '-infinity'::timestamptz),
        c.id
      ) > (p_after_reviewed_at, p_after_candidate_id)
    )
  order by coalesce(c.reviewed_at, '-infinity'::timestamptz) asc, c.id asc
  limit greatest(1, least(coalesce(p_page_size, 500), 500));
$function$;

create or replace function public.tc_advance_external_job_publisher_cursor(
  p_expected_version bigint,
  p_cursor_reviewed_at timestamptz,
  p_cursor_candidate_id uuid,
  p_reset boolean default false
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  changed integer;
begin
  if not coalesce(p_reset, false)
     and (p_cursor_reviewed_at is null or p_cursor_candidate_id is null) then
    raise exception 'Both external publisher cursor values are required unless resetting the scan cycle';
  end if;

  update private.external_job_publisher_state
  set cursor_reviewed_at = case when p_reset then null else p_cursor_reviewed_at end,
      cursor_candidate_id = case when p_reset then null else p_cursor_candidate_id end,
      version = version + 1,
      updated_at = now()
  where id = 1 and version = p_expected_version;
  get diagnostics changed = row_count;
  return changed = 1;
end;
$function$;

revoke all on function public.tc_get_external_job_publisher_cursor() from public, anon, authenticated;
revoke all on function public.tc_get_external_job_candidate_queue_page(timestamptz, uuid, integer) from public, anon, authenticated;
revoke all on function public.tc_advance_external_job_publisher_cursor(bigint, timestamptz, uuid, boolean) from public, anon, authenticated;
grant execute on function public.tc_get_external_job_publisher_cursor() to service_role;
grant execute on function public.tc_get_external_job_candidate_queue_page(timestamptz, uuid, integer) to service_role;
grant execute on function public.tc_advance_external_job_publisher_cursor(bigint, timestamptz, uuid, boolean) to service_role;
