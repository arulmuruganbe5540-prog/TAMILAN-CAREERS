-- Prevent public and authenticated clients from mutating simple views that
-- project private/international jobs. SECURITY INVOKER makes base-table RLS
-- and caller privileges apply to view queries.
CREATE OR REPLACE VIEW public.private_jobs
WITH (security_invoker = true)
AS
SELECT
  id,
  title AS job_title,
  organization AS employer_name,
  official_notification_url,
  official_apply_url AS application_url,
  source_url AS official_website_url,
  (metadata ->> 'notification_number') AS notification_number
FROM public.jobs
WHERE category = 'private';

CREATE OR REPLACE VIEW public.international_jobs
WITH (security_invoker = true)
AS
SELECT
  id,
  title AS job_title,
  organization AS employer_name,
  official_notification_url,
  official_apply_url AS application_url,
  source_url AS official_website_url,
  (metadata ->> 'notification_number') AS notification_number
FROM public.jobs
WHERE category = 'international';

-- Keep read-only compatibility for clients that consume these views.
REVOKE ALL PRIVILEGES ON TABLE public.private_jobs, public.international_jobs
FROM anon, authenticated;
GRANT SELECT ON TABLE public.private_jobs, public.international_jobs
TO anon, authenticated;

-- Do not automatically expose future public tables/views or sequences.
-- Each new object must receive explicit least-privilege grants in its migration.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
REVOKE ALL PRIVILEGES ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
REVOKE ALL PRIVILEGES ON SEQUENCES FROM anon, authenticated;
