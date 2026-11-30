-- Run after verified_external_job_publisher_fixture.sql and its migration on an isolated DB.
begin;
set local role service_role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);

DO $test$
declare
  v_user constant uuid := '11111111-1111-4111-8111-111111111111';
  v_india_id constant uuid := '22222222-2222-4222-8222-222222222222';
  v_intl_id constant uuid := '33333333-3333-4333-8333-333333333333';
  v_board_id constant uuid := '44444444-4444-4444-8444-444444444444';
  v_expired_id constant uuid := '55555555-5555-4555-8555-555555555555';
  v_duplicate_id constant uuid := '66666666-6666-4666-8666-666666666666';
  v_deadline text := to_char(current_date + 3, 'YYYY-MM-DD');
  v_posted text := to_char(current_date - 1, 'YYYY-MM-DD');
  v_verification jsonb;
  v_result jsonb;
  v_blocked boolean;
  v_job_id uuid;
begin
  insert into public.external_job_sources(id,source_name,source_type,country,base_url,enabled)
  values
    ('india-source','Example India Careers','india_company','India','https://careers.example.in',true),
    ('global-source','Example Global Careers','foreign_company','Global','https://jobs.example.com',true),
    ('india-board','Example Job Board','india_job_board','India','https://board.example.in',true),
    ('india-expired','Expired Example Careers','india_company','India','https://expired.example.in',true),
    ('india-duplicate','Duplicate Example Careers','india_company','India','https://careers.example.in',true);

  v_verification := jsonb_build_object(
    'source_identity_verified',true,
    'original_job_page_opened',true,
    'employer_identity_verified',true,
    'job_facts_verified',true,
    'eligibility_verified',true,
    'dates_verified',true,
    'official_apply_url_verified',true,
    'duplicate_checked',true,
    'authenticity_confirmed',true,
    'duplicate_status','new_candidate',
    'verified_by',v_user::text,
    'verified_at',now()::text,
    'analysis',jsonb_build_object(
      'structured',true,
      'status','ready_for_admin_review',
      'expired',false,
      'ai_review',jsonb_build_object('status','completed','authenticity_risk','Low'),
      'fields',jsonb_build_object(
        'title','Verified India Engineer',
        'company','Example India Ltd',
        'description','A verified engineering role with detailed responsibilities, experience expectations and application instructions.',
        'location','Chennai, Tamil Nadu',
        'country_name','India',
        'application_url','https://careers.example.in/apply/123',
        'date_posted',v_posted,
        'valid_through',v_deadline,
        'employment_type','Full time',
        'structured_jobposting_found',true
      )
    )
  );

  insert into public.external_job_candidates(id,source_id,title,official_url,country,region,source_type,verification,status,reviewed_by,reviewed_at)
  values (v_india_id,'india-source','Verified India Engineer','https://careers.example.in/jobs/123','India','Chennai','india_company',v_verification,'verified',v_user,now());

  update public.mangai_control_modules set enabled=false where module_key='global_automation';
  v_blocked := false;
  begin
    perform public.tc_publish_verified_external_job_candidate(v_india_id);
  exception when others then
    if position('paused' in lower(sqlerrm)) > 0 then v_blocked := true; else raise; end if;
  end;
  if not v_blocked then raise exception 'Global pause did not block external publication'; end if;
  if (select status from public.external_job_candidates where id=v_india_id) <> 'verified' then
    raise exception 'Global pause modified external candidate state';
  end if;
  update public.mangai_control_modules set enabled=true where module_key='global_automation';

  update public.mangai_control_modules set enabled=false where module_key='private_jobs';
  v_blocked := false;
  begin
    perform public.tc_publish_verified_external_job_candidate(v_india_id);
  exception when others then
    if position('paused' in lower(sqlerrm)) > 0 then v_blocked := true; else raise; end if;
  end;
  if not v_blocked then raise exception 'Private publisher ignored the Owner pause control'; end if;
  if (select status from public.external_job_candidates where id=v_india_id) <> 'verified' then
    raise exception 'Paused Private candidate was modified';
  end if;
  if exists (select 1 from public.private_jobs where job_title='Verified India Engineer') then
    raise exception 'Paused Private candidate was published';
  end if;
  update public.mangai_control_modules set enabled=true where module_key='private_jobs';

  v_result := public.tc_publish_verified_external_job_candidate(v_india_id);
  if v_result->>'success' <> 'true' or v_result->>'table' <> 'private_jobs' then
    raise exception 'Indian Private candidate was not published to private_jobs: %', v_result;
  end if;
  v_job_id := (v_result->>'job_id')::uuid;
  if not exists (select 1 from public.private_jobs where id=v_job_id and status='published' and is_admin_managed=true and company_id is null and country_name='India') then
    raise exception 'Published Indian Private row is missing required public/admin-managed fields';
  end if;
  if not exists (select 1 from public.external_job_candidates where id=v_india_id and status='published' and verification #>> '{publication,job_id}'=v_job_id::text) then
    raise exception 'Candidate status/publication metadata was not updated atomically';
  end if;

  v_result := public.tc_publish_verified_external_job_candidate(v_india_id);
  if v_result->>'idempotent' <> 'true' or v_result->>'job_id' <> v_job_id::text then
    raise exception 'Retry did not return the original publication result: %', v_result;
  end if;
  if (select count(*) from public.private_jobs where job_code='TCX-2222222222224222') <> 1 then
    raise exception 'Idempotent retry created a duplicate Indian Private job';
  end if;

  v_verification := jsonb_set(v_verification,'{analysis,fields,title}','"Verified International Analyst"'::jsonb,true);
  v_verification := jsonb_set(v_verification,'{analysis,fields,company}','"Example Global Ltd"'::jsonb,true);
  v_verification := jsonb_set(v_verification,'{analysis,fields,location}','"Toronto, Canada"'::jsonb,true);
  v_verification := jsonb_set(v_verification,'{analysis,fields,country_name}','"Canada"'::jsonb,true);
  v_verification := jsonb_set(v_verification,'{analysis,fields,application_url}','"https://jobs.example.com/apply/456"'::jsonb,true);
  v_verification := jsonb_set(v_verification,'{analysis,fields,valid_through}',to_jsonb(v_deadline),true);
  v_verification := jsonb_set(v_verification,'{analysis,fields,date_posted}',to_jsonb(v_posted),true);
  insert into public.external_job_candidates(id,source_id,title,official_url,country,region,source_type,verification,status,reviewed_by,reviewed_at)
  values (v_intl_id,'global-source','Verified International Analyst','https://jobs.example.com/job/456','Global','Toronto','foreign_company',v_verification,'verified',v_user,now());
  update public.mangai_control_modules set enabled=false where module_key='international_jobs';
  v_blocked := false;
  begin
    perform public.tc_publish_verified_external_job_candidate(v_intl_id);
  exception when others then
    if position('paused' in lower(sqlerrm)) > 0 then v_blocked := true; else raise; end if;
  end;
  if not v_blocked then raise exception 'International publisher ignored the Owner pause control'; end if;
  if (select status from public.external_job_candidates where id=v_intl_id) <> 'verified' then
    raise exception 'Paused International candidate was modified';
  end if;
  if exists (select 1 from public.international_jobs where job_title='Verified International Analyst') then
    raise exception 'Paused International candidate was published';
  end if;
  update public.mangai_control_modules set enabled=true where module_key='international_jobs';

  v_result := public.tc_publish_verified_external_job_candidate(v_intl_id);
  if v_result->>'success' <> 'true' or v_result->>'table' <> 'international_jobs' then
    raise exception 'International candidate was not published to international_jobs: %', v_result;
  end if;
  if not exists (select 1 from public.international_jobs where id=(v_result->>'job_id')::uuid and status='published' and is_admin_managed=true and company_id is null and country_name='Canada' and job_sector='private') then
    raise exception 'Published International row is missing required country/market fields';
  end if;

  v_verification := jsonb_set(v_verification,'{analysis,fields,valid_through}',to_jsonb(v_deadline),true);
  insert into public.external_job_candidates(id,source_id,title,official_url,country,region,source_type,verification,status,reviewed_by,reviewed_at)
  values (v_board_id,'india-board','Board Listed Engineer','https://board.example.in/jobs/789','India','India','india_job_board',v_verification,'verified',v_user,now());
  v_blocked := false;
  begin
    perform public.tc_publish_verified_external_job_candidate(v_board_id);
  exception when others then
    v_blocked := position('Only registered Indian or international employer career sites' in sqlerrm) > 0;
  end;
  if not v_blocked then raise exception 'Third-party job board candidate was not blocked'; end if;

  v_verification := jsonb_set(v_verification,'{analysis,fields,title}','"Expired Private Engineer"'::jsonb,true);
  v_verification := jsonb_set(v_verification,'{analysis,fields,company}','"Expired Example Ltd"'::jsonb,true);
  v_verification := jsonb_set(v_verification,'{analysis,fields,location}','"Coimbatore, Tamil Nadu"'::jsonb,true);
  v_verification := jsonb_set(v_verification,'{analysis,fields,country_name}','"India"'::jsonb,true);
  v_verification := jsonb_set(v_verification,'{analysis,fields,application_url}','"https://expired.example.in/apply/101"'::jsonb,true);
  v_verification := jsonb_set(v_verification,'{analysis,fields,valid_through}',to_jsonb(to_char(current_date - 1,'YYYY-MM-DD')),true);
  insert into public.external_job_candidates(id,source_id,title,official_url,country,region,source_type,verification,status,reviewed_by,reviewed_at)
  values (v_expired_id,'india-expired','Expired Private Engineer','https://expired.example.in/jobs/101','India','India','india_company',v_verification,'verified',v_user,now());
  v_blocked := false;
  begin
    perform public.tc_publish_verified_external_job_candidate(v_expired_id);
  exception when others then
    v_blocked := position('Application deadline is invalid or has passed' in sqlerrm) > 0;
  end;
  if not v_blocked then raise exception 'Expired candidate was not blocked'; end if;

  v_verification := jsonb_set(v_verification,'{analysis,fields,title}','"Duplicate Private Engineer"'::jsonb,true);
  v_verification := jsonb_set(v_verification,'{analysis,fields,company}','"Example India Ltd"'::jsonb,true);
  v_verification := jsonb_set(v_verification,'{analysis,fields,location}','"Chennai, Tamil Nadu"'::jsonb,true);
  v_verification := jsonb_set(v_verification,'{analysis,fields,country_name}','"India"'::jsonb,true);
  v_verification := jsonb_set(v_verification,'{analysis,fields,application_url}','"https://careers.example.in/apply/123"'::jsonb,true);
  v_verification := jsonb_set(v_verification,'{analysis,fields,valid_through}',to_jsonb(v_deadline),true);
  insert into public.external_job_candidates(id,source_id,title,official_url,country,region,source_type,verification,status,reviewed_by,reviewed_at)
  values (v_duplicate_id,'india-duplicate','Duplicate Private Engineer','https://careers.example.in/jobs/123','India','Chennai','india_company',v_verification,'verified',v_user,now());
  v_blocked := false;
  begin
    perform public.tc_publish_verified_external_job_candidate(v_duplicate_id);
  exception when others then
    v_blocked := position('matching job already exists' in lower(sqlerrm)) > 0;
  end;
  if not v_blocked then raise exception 'Cross-table duplicate candidate was not blocked'; end if;

  if exists (select 1 from public.private_jobs where job_title in ('Board Listed Engineer','Expired Private Engineer','Duplicate Private Engineer')) then
    raise exception 'A blocked candidate created a public job row';
  end if;
end;
$test$;

commit;
