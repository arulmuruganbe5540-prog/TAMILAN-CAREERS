-- Disposable PostgreSQL smoke test. Never points at Supabase or production.
\set ON_ERROR_STOP on
do $$ begin
 if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
 if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
 if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role nologin; end if;
end $$;
insert into public.mangai_control_modules values('global_automation',true),('government_jobs',true);
insert into public.government_notice_sources values('10000000-0000-4000-8000-000000000001',true,'central',null,'https://gov.example','Example Authority');
insert into public.government_notice_reviews values(
 '20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','pending',
 jsonb_build_object('pdf_extraction',jsonb_build_object('text',repeat('Official recruitment notice extracted text. ',5)),
 'verified_notice_facts',jsonb_build_object('verified_by','30000000-0000-4000-8000-000000000001','verified_at','2026-12-16T12:00:00+00:00')),
 jsonb_build_object('verified_by','30000000-0000-4000-8000-000000000001','verified_at','2026-12-16T12:00:00+00:00'),
 'recruitment','completed','30000000-0000-4000-8000-000000000001','2026-12-16T12:00:00+00:00',
 'Example recruitment notice','EX-2026-01','2026-12-01','2026-12-10','2027-01-31',10,
 'Applicants must hold a recognised university degree.','https://gov.example/notices/EX-2026-01',now()
);
select set_config('request.jwt.claims','{"role":"service_role"}',false);
do $$ declare rejected boolean:=false; begin
 begin perform private.tc_publish_verified_government_notice('20000000-0000-4000-8000-000000000001');
 exception when others then
  if sqlerrm='All manual notice verification checks are required' then rejected:=true; else raise; end if;
 end;
 if not rejected then raise exception 'Missing verification evidence was not rejected'; end if;
end $$;
update public.government_notice_reviews set category=null where id='20000000-0000-4000-8000-000000000001';
do $$ declare rejected boolean:=false; begin
 begin perform private.tc_publish_verified_government_notice('20000000-0000-4000-8000-000000000001');
 exception when others then
  if sqlerrm='Only fully extracted recruitment notices may be published' then rejected:=true; else raise; end if;
 end;
 if not rejected then raise exception 'NULL notice category was not rejected'; end if;
end $$;
do $$ begin
 if has_function_privilege('anon','private.tc_publish_verified_government_notice(uuid)','EXECUTE')
 or has_function_privilege('authenticated','private.tc_publish_verified_government_notice(uuid)','EXECUTE')
 or not has_function_privilege('service_role','private.tc_publish_verified_government_notice(uuid)','EXECUTE')
 then raise exception 'Internal RPC ACL is not service_role-only'; end if;
 if has_function_privilege('anon','public.tc_publish_verified_government_notice(uuid)','EXECUTE')
 or has_function_privilege('authenticated','public.tc_publish_verified_government_notice(uuid)','EXECUTE')
 or not has_function_privilege('service_role','public.tc_publish_verified_government_notice(uuid)','EXECUTE')
 then raise exception 'Wrapper RPC ACL is not service_role-only'; end if;
end $$;

-- Restore a fully verified, internally consistent fixture and prove the happy path.
update public.government_notice_reviews
set category='recruitment',
    ai_extraction_status='completed',
    details=jsonb_build_object(
      'pdf_extraction',jsonb_build_object('text',repeat('Official recruitment notice extracted text. ',5)),
      'verified_notice_facts',jsonb_build_object(
        'verified_by','30000000-0000-4000-8000-000000000001',
        'verified_at','2026-12-16T12:00:00+00:00',
        'notice_reference','EX-2026-01',
        'notice_date','2026-12-01',
        'application_start','2026-12-10',
        'application_end','2027-01-31',
        'vacancies',10,
        'eligibility_summary','Applicants must hold a recognised university degree.',
        'official_apply_url','https://gov.example/apply/EX-2026-01',
        'public_title','Example Government Recruitment 2026',
        'public_description','Applications are invited for ten posts. Review the official notice and eligibility conditions before applying through the official portal.',
        'original_source_content',repeat('Official recruitment notice source text retained for audit. ',3)
      )
    ),
    verification=jsonb_build_object(
      'verified_by','30000000-0000-4000-8000-000000000001',
      'verified_at','2026-12-16T12:00:00+00:00',
      'notice_document_opened',true,
      'notification_number_verified',true,
      'dates_verified',true,
      'vacancies_verified',true,
      'eligibility_verified',true,
      'application_link_verified',true,
      'duplicate_checked',true,
      'duplicate_status','no_exact_duplicate_found',
      'authenticity_risk','low',
      'apply_url_host_verified',true,
      'verified_official_apply_url','https://gov.example/apply/EX-2026-01'
    )
where id='20000000-0000-4000-8000-000000000001';

do $smoke$
declare result jsonb;
begin
  result := private.tc_publish_verified_government_notice('20000000-0000-4000-8000-000000000001');
  if result->>'success' is distinct from 'true'
     or result->>'idempotent' is distinct from 'false'
     or result->>'status' is distinct from 'published' then
    raise exception 'A complete verified notice did not publish successfully: %',result;
  end if;
  if (select count(*) from public.government_jobs) <> 1 then
    raise exception 'Publisher did not create exactly one public Government job';
  end if;
  if (select status from public.government_notice_reviews where id='20000000-0000-4000-8000-000000000001') <> 'published' then
    raise exception 'Review row was not atomically marked published';
  end if;
end $smoke$;

do $smoke$
declare result jsonb;
begin
  result := private.tc_publish_verified_government_notice('20000000-0000-4000-8000-000000000001');
  if result->>'success' is distinct from 'true'
     or result->>'idempotent' is distinct from 'true' then
    raise exception 'Repeated publish did not return an idempotent success: %',result;
  end if;
  if (select count(*) from public.government_jobs) <> 1 then
    raise exception 'Repeated publish created a duplicate Government job';
  end if;
end $smoke$;

select 'verified Government publisher SQL smoke test: PASS' as result;
