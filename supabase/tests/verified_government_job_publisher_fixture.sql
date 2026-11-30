create schema if not exists auth;
create schema if not exists private;
create table if not exists public.mangai_control_modules(
 module_key text primary key,
 display_name text not null,
 category text not null,
 description text not null default '',
 enabled boolean not null default true
);
insert into public.mangai_control_modules(module_key,display_name,category,enabled)
values
 ('global_automation','Global Job Automation','orchestration',true),
 ('government_jobs','Government Job Intelligence','jobs',true),
 ('private_jobs','Indian Private Job Intelligence','jobs',true),
 ('international_jobs','International Job Intelligence','jobs',true)
on conflict (module_key) do update set enabled=true;
grant select, update on public.mangai_control_modules to service_role;
create or replace function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb
$$;
do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
do $role$ begin create role service_role nologin bypassrls; exception when duplicate_object then alter role service_role bypassrls; end $role$;
create table public.government_notice_sources(
 id text primary key, authority text not null, scope text not null, state text,
 base_url text not null, enabled boolean not null default true,
 created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
create table public.government_notice_reviews(
 id uuid primary key, source_id text not null references public.government_notice_sources(id),
 title text not null, official_url text not null unique, category text not null,
 notice_reference text, notice_date date, application_start date, application_end date,
 vacancies integer, eligibility_summary text, details jsonb not null default '{}',
 verification jsonb not null default '{}', status text not null default 'pending',
 verification_method text, verified_at timestamptz, verified_by uuid,
 rejection_reason text, created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(), ai_extraction_status text not null default 'pending'
);
create table public.government_jobs(
 id uuid primary key default gen_random_uuid(), job_title text not null, job_slug text unique,
 job_code text unique, description text not null, vacancies integer,
 application_url text, application_deadline timestamptz, status text not null default 'draft',
 published_at timestamptz, created_by uuid, location text, education_level text, qualification_tags jsonb not null default '[]',
 employer_name text, official_website_url text, official_notification_url text,
 recruitment_authority text, notification_number text, notification_date date,
 country_name text not null, is_admin_managed boolean not null default false,
 government_scope text, department_name text, government_category text, job_type_label text,
 application_start_date date, state_name text, job_category text, how_to_apply text, additional_info text
);
