-- Disposable PostgreSQL smoke test. Never points at Supabase or production.
\set ON_ERROR_STOP on
do $$ begin
 if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
 if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
 if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role nologin; end if;
end $$;
create schema if not exists auth;
create schema if not exists private;
create or replace function auth.jwt() returns jsonb language sql stable
as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
create table public.government_notice_reviews(
 id uuid primary key, source_id uuid, status text, details jsonb, verification jsonb,
 category text, ai_extraction_status text, verified_by uuid, verified_at timestamptz,
 title text, notice_reference text, notice_date date, application_start date,
 application_end date, vacancies integer, eligibility_summary text, official_url text, updated_at timestamptz
);
create table public.government_notice_sources(id uuid primary key,enabled boolean,scope text,state text,base_url text,authority text);
create table public.mangai_control_modules(module_key text primary key,enabled boolean);
create table public.government_jobs(
 id uuid,job_title text,job_slug text,job_code text,description text,vacancies integer,
 application_url text,application_deadline timestamptz,status text,published_at timestamptz,created_by uuid,
 location text,education_level text,qualification_tags jsonb,employer_name text,official_website_url text,
 official_notification_url text,recruitment_authority text,notification_number text,notification_date date,
 country_name text,is_admin_managed boolean,government_scope text,department_name text,government_category text,
 job_type_label text,application_start_date date,state_name text,job_category text,how_to_apply text,additional_info text
);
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
select 'verified Government publisher SQL smoke test: PASS' as result;
