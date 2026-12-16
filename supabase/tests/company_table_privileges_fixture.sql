-- Disposable CI fixture only. Run against an empty local PostgreSQL test database.
drop table if exists public.companies cascade;
create table public.companies (
  id uuid primary key,
  owner_user_id uuid,
  company_name text,
  company_slug text,
  description text,
  website_url text,
  logo_path text,
  industry text,
  company_size text,
  registration_number text,
  verification_status text,
  created_at timestamptz,
  updated_at timestamptz,
  private_jobs_verification_status text,
  international_jobs_verification_status text
);

-- Simulate the former broad client grants that the migration must remove.
grant select, insert, update on table public.companies to anon, authenticated;
