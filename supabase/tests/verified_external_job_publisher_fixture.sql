-- Minimal isolated PostgreSQL fixture for the external publisher migration.
DO $$ BEGIN CREATE ROLE anon NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE ROLE authenticated NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
do $role$ begin create role service_role nologin bypassrls; exception when duplicate_object then alter role service_role bypassrls; end $role$;

create schema if not exists auth;
create schema if not exists private;

create table if not exists public.mangai_control_modules (
  module_key text primary key,
  display_name text not null,
  category text not null,
  description text not null default '',
  enabled boolean not null default true
);
insert into public.mangai_control_modules
  (module_key, display_name, category, enabled)
values
  ('global_automation', 'Global Job Automation', 'orchestration', true),
  ('private_jobs', 'Indian Private Job Intelligence', 'jobs', true),
  ('international_jobs', 'International Job Intelligence', 'jobs', true),
  ('government_jobs', 'Government Job Intelligence', 'jobs', true)
on conflict (module_key) do update set enabled = true;
grant select, update on public.mangai_control_modules to service_role;
create or replace function auth.jwt()
returns jsonb
language sql
stable
as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb;
$$;

create table public.external_job_sources (
  id text primary key,
  source_name text not null,
  source_type text not null,
  country text not null,
  base_url text not null,
  enabled boolean not null default true
);

create table public.external_job_candidates (
  id uuid primary key,
  source_id text not null references public.external_job_sources(id),
  title text not null,
  official_url text not null,
  country text,
  region text,
  source_type text not null,
  verification jsonb not null default '{}'::jsonb,
  status text not null default 'pending',
  reviewed_by uuid,
  reviewed_at timestamptz,
  updated_at timestamptz not null default now()
);

create table public.private_jobs (
  id uuid primary key,
  company_id uuid,
  job_title text not null,
  job_slug text unique,
  job_code text unique,
  description text not null,
  employment_type text,
  salary_min numeric,
  salary_max numeric,
  salary_currency char(3),
  salary_period text,
  vacancies integer,
  application_url text,
  application_deadline timestamptz,
  status text not null,
  published_at timestamptz,
  created_by uuid,
  updated_at timestamptz,
  location text,
  education_level text,
  required_skills text,
  employer_name text,
  official_website_url text,
  recruitment_authority text,
  notification_date date,
  country_name text not null check (lower(btrim(country_name)) = 'india'),
  is_admin_managed boolean not null default false,
  qualification_tags jsonb not null default '[]'::jsonb,
  how_to_apply text,
  additional_info text
);

create table public.international_jobs (
  id uuid primary key,
  company_id uuid,
  job_title text not null,
  job_slug text unique,
  job_code text unique,
  description text not null,
  employment_type text,
  salary_min numeric,
  salary_max numeric,
  salary_currency char(3),
  salary_period text,
  vacancies integer,
  application_url text,
  application_deadline timestamptz,
  status text not null,
  published_at timestamptz,
  created_by uuid,
  updated_at timestamptz,
  location text,
  education_level text,
  required_skills text,
  employer_name text,
  official_website_url text,
  recruitment_authority text,
  notification_date date,
  country_name text not null check (lower(btrim(country_name)) <> 'india'),
  is_admin_managed boolean not null default false,
  qualification_tags jsonb not null default '[]'::jsonb,
  how_to_apply text,
  additional_info text,
  job_sector text,
  country_code text,
  visa_type text,
  work_permit text,
  visa_sponsorship_available boolean not null default false,
  relocation_support boolean not null default false,
  language_requirements text,
  visa_notes text,
  experience_requirement text
);

-- The isolated test session runs as service_role to exercise the exact RPC grants.
grant select, insert, update on public.external_job_sources, public.external_job_candidates,
  public.private_jobs, public.international_jobs to service_role;
