-- Disposable CI fixture only. Run against an empty local PostgreSQL test database.
DO $roles$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    CREATE ROLE anon NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN;
  END IF;
END;
$roles$;

DROP TABLE IF EXISTS public.companies CASCADE;
CREATE TABLE public.companies (
  id uuid PRIMARY KEY,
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
GRANT SELECT, INSERT, UPDATE ON TABLE public.companies TO anon, authenticated;
