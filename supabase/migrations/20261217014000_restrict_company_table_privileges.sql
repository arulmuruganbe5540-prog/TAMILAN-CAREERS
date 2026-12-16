-- Restrict direct client privileges on company records.
-- Registration and market-verification changes remain behind the existing
-- SECURITY DEFINER RPCs. Employer profile editing keeps only the six columns
-- used by company-job-portal.html.
--
-- This migration is committed to the feature branch only; do not apply to
-- production until the reviewed PR is approved.

begin;

revoke truncate, trigger, references, maintain
on table public.companies
from anon, authenticated;

-- Remove both table-level and separately granted column-level client writes.
revoke insert, update
on table public.companies
from anon, authenticated;

revoke insert (
  id, owner_user_id, company_name, company_slug, description,
  website_url, logo_path, industry, company_size, registration_number,
  verification_status, created_at, updated_at,
  private_jobs_verification_status,
  international_jobs_verification_status
)
on table public.companies from anon;

revoke insert (
  id, owner_user_id, company_name, company_slug, description,
  website_url, logo_path, industry, company_size, registration_number,
  verification_status, created_at, updated_at,
  private_jobs_verification_status,
  international_jobs_verification_status
)
on table public.companies from authenticated;

revoke update (
  id, owner_user_id, company_name, company_slug, description,
  website_url, logo_path, industry, company_size, registration_number,
  verification_status, created_at, updated_at,
  private_jobs_verification_status,
  international_jobs_verification_status
)
on table public.companies from anon;

revoke update (
  id, owner_user_id, company_name, company_slug, description,
  website_url, logo_path, industry, company_size, registration_number,
  verification_status, created_at, updated_at,
  private_jobs_verification_status,
  international_jobs_verification_status
)
on table public.companies from authenticated;

grant update (
  company_name, description, website_url,
  industry, company_size, updated_at
)
on table public.companies to authenticated;

commit;
