-- Atomic publisher for manually verified Government recruitment notices.
-- Development branch only. Do not apply to production without explicit approval.
create or replace function private.tc_publish_verified_government_notice(p_review_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  r public.government_notice_reviews%rowtype;
  s public.government_notice_sources%rowtype;
  f jsonb;
  v jsonb;
  pdf_text text;
  html_text text;
  public_title text;
  public_description text;
  source_content text;
  apply_url text;
  deadline date;
  job_id uuid;
  slug text;
  code text;
  is_tn boolean;
  pub jsonb;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception 'Only trusted publisher service may publish Government jobs';
  end if;

  select * into r from public.government_notice_reviews where id=p_review_id for update;
  if not found then raise exception 'Government notice review not found'; end if;

  if r.status='published' then
    pub := coalesce(r.details,'{}'::jsonb)->'publication';
    return jsonb_build_object('success',true,'idempotent',true,
      'review_id',p_review_id,'job_id',pub->>'job_id','status','published');
  end if;
  if r.status <> 'pending' then raise exception 'Only pending verified notices can be published'; end if;
  if not exists (
    select 1 from public.mangai_control_modules
    where module_key = 'global_automation' and enabled is true
  ) or not exists (
    select 1 from public.mangai_control_modules
    where module_key = 'government_jobs' and enabled is true
  ) then
    raise exception 'Government automation is paused or its Owner control state is unavailable';
  end if;

  select * into s from public.government_notice_sources where id=r.source_id and enabled=true;
  if not found then raise exception 'Registered Government source missing or disabled'; end if;

  f := coalesce(r.details->'verified_notice_facts','{}'::jsonb);
  v := coalesce(r.verification,'{}'::jsonb);
  pdf_text := coalesce(r.details #>> '{pdf_extraction,text}','');
  html_text := coalesce(r.details #>> '{html_extraction,text}','');
  if r.category is distinct from 'recruitment'
     or r.ai_extraction_status is distinct from 'completed'
     or greatest(length(btrim(pdf_text)),length(btrim(html_text))) < 100 then
    raise exception 'Only fully extracted recruitment notices may be published';
  end if;
  if r.verified_by is null or r.verified_at is null
     or f->>'verified_by' is distinct from r.verified_by::text
     or nullif(f->>'verified_at','')::timestamptz is distinct from r.verified_at then
    raise exception 'Super Admin verification audit metadata missing';
  end if;
  if v->>'verified_by' is distinct from r.verified_by::text
     or nullif(v->>'verified_at','')::timestamptz is distinct from r.verified_at then
    raise exception 'Verification evidence does not match reviewer audit';
  end if;
  -- IS DISTINCT FROM is intentional: missing JSON keys must fail closed,
  -- because NULL comparisons inside PL/pgSQL IF would otherwise be treated as not true.
  if v->>'notice_document_opened' is distinct from 'true'
     or v->>'notification_number_verified' is distinct from 'true'
     or v->>'dates_verified' is distinct from 'true'
     or v->>'vacancies_verified' is distinct from 'true'
     or v->>'eligibility_verified' is distinct from 'true'
     or v->>'application_link_verified' is distinct from 'true'
     or v->>'duplicate_checked' is distinct from 'true'
     or coalesce(v->>'duplicate_status','') not in ('no_exact_duplicate_found','manually_confirmed_distinct')
     or v->>'authenticity_risk' is distinct from 'low'
     or v->>'apply_url_host_verified' is distinct from 'true' then
    raise exception 'All manual notice verification checks are required';
  end if;
  if nullif(btrim(r.title),'') is null or length(btrim(r.title)) < 5
     or nullif(btrim(r.notice_reference),'') is null
     or r.notice_date is null or r.application_start is null or r.application_end is null
     or r.application_end < (now() at time zone 'Asia/Kolkata')::date
     or r.vacancies is null or r.vacancies < 0
     or length(btrim(coalesce(r.eligibility_summary,''))) < 20 then
    raise exception 'Verified recruitment facts are incomplete or expired';
  end if;
  if f->>'notice_reference' is distinct from r.notice_reference
     or f->>'notice_date' is distinct from r.notice_date::text
     or f->>'application_start' is distinct from r.application_start::text
     or f->>'application_end' is distinct from r.application_end::text
     or f->>'vacancies' is distinct from r.vacancies::text
     or f->>'eligibility_summary' is distinct from r.eligibility_summary then
    raise exception 'Top-level notice facts do not match verified evidence';
  end if;
  apply_url := coalesce(v->>'verified_official_apply_url','');
  if apply_url !~* '^https://' or f->>'official_apply_url' is distinct from apply_url then
    raise exception 'Official Apply destination is missing or inconsistent';
  end if;
  if coalesce(r.official_url,'') !~* '^https://' or not (
    lower(split_part(regexp_replace(r.official_url,'^https://','','i'), '/', 1)) =
      lower(split_part(regexp_replace(s.base_url,'^https://','','i'), '/', 1))
    or lower(split_part(regexp_replace(r.official_url,'^https://','','i'), '/', 1)) like
      '%.' || lower(split_part(regexp_replace(s.base_url,'^https://','','i'), '/', 1))
  ) then
    raise exception 'Notice URL is not on the registered HTTPS source host';
  end if;

  is_tn := lower(s.scope)='state' and lower(coalesce(s.state,''))='tamil nadu';
  if is_tn then
    public_title := btrim(coalesce(f #>> '{tamil_public_listing,title}',''));
    public_description := btrim(coalesce(f #>> '{tamil_public_listing,description}',''));
    source_content := btrim(coalesce(f->>'original_source_content',''));
    if length(public_title)<5 or length(public_description)<40 or length(source_content)<100 then
      raise exception 'Tamil Nadu listings require Tamil title, description and separately preserved original source content';
    end if;
  else
    public_title := btrim(coalesce(f->>'public_title',r.title));
    public_description := btrim(coalesce(f->>'public_description',''));
    source_content := btrim(coalesce(f->>'original_source_content',pdf_text,html_text));
    if length(public_title)<5 or length(public_description)<40 or length(source_content)<100 then
      raise exception 'Public job description and preserved official source content are required';
    end if;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(lower(r.official_url),0));
  if exists (select 1 from public.government_jobs j
      where lower(coalesce(j.official_notification_url,''))=lower(r.official_url)
         or lower(coalesce(j.application_url,''))=lower(apply_url)
         or (lower(btrim(j.job_title))=lower(public_title)
             and lower(btrim(coalesce(j.notification_number,'')))=lower(r.notice_reference))) then
    raise exception 'Duplicate Government job already exists';
  end if;

  job_id := gen_random_uuid();
  slug := 'government-' || left(replace(job_id::text,'-',''),20);
  code := 'TCG-' || upper(left(replace(job_id::text,'-',''),16));
  insert into public.government_jobs (
    id, job_title, job_slug, job_code, description, vacancies,
    application_url, application_deadline, status, published_at, created_by,
    location, education_level, qualification_tags, employer_name, official_website_url,
    official_notification_url, recruitment_authority, notification_number,
    notification_date, country_name, is_admin_managed, government_scope,
    department_name, government_category, job_type_label, application_start_date,
    state_name, job_category, how_to_apply, additional_info
  ) values (
    job_id, public_title, slug, code, public_description, r.vacancies,
    apply_url, (r.application_end + time '23:59:59') at time zone 'Asia/Kolkata',
    'published', now(), r.verified_by,
    coalesce(nullif(f->>'location',''),s.state,'India'),
    r.eligibility_summary, coalesce(case when jsonb_typeof(f->'qualification_tags')='array' then f->'qualification_tags' end,'[]'::jsonb), s.authority, s.base_url, r.official_url,
    s.authority, r.notice_reference, r.notice_date, 'India', true,
    case when lower(s.scope)='central' then 'central' else 'state' end,
    s.authority, 'Recruitment', 'Government Recruitment',
    r.application_start, s.state, 'Government',
    'Apply only through the official application link provided above.',
    'Verified against the registered official notice. Original source content retained in the private review record.'
  );

  pub := jsonb_build_object('job_id',job_id,'published_at',now(),
    'publisher_version',1,'scope',s.scope,'state',s.state);
  update public.government_notice_reviews
    set status='published',
        details=jsonb_set(coalesce(details,'{}'::jsonb),'{publication}',pub,true),
        updated_at=now()
    where id=p_review_id;
  return jsonb_build_object('success',true,'idempotent',false,
    'review_id',p_review_id,'job_id',job_id,'status','published');
end;
$function$;

revoke all on function private.tc_publish_verified_government_notice(uuid) from public,anon,authenticated;
grant usage on schema private to service_role;
grant execute on function private.tc_publish_verified_government_notice(uuid) to service_role;

create or replace function public.tc_publish_verified_government_notice(p_review_id uuid)
returns jsonb language sql security invoker set search_path=''
as $function$ select private.tc_publish_verified_government_notice(p_review_id); $function$;
revoke all on function public.tc_publish_verified_government_notice(uuid) from public,anon,authenticated;
grant execute on function public.tc_publish_verified_government_notice(uuid) to service_role;
