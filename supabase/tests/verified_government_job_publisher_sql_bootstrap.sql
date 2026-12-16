-- Minimal disposable schema required to compile the publisher migration.
\set ON_ERROR_STOP on
do $$ begin
 if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
 if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
 if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role nologin; end if;
end $$;
create schema auth;
create schema private;
create function auth.jwt() returns jsonb language sql stable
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
