-- Least-privilege Data API grants for the rebuilt portal foundation.
-- RLS policies remain the row-level authorization boundary.
REVOKE ALL PRIVILEGES ON TABLE
  public.profiles,
  public.employers,
  public.jobs,
  public.job_applications,
  public.saved_jobs,
  public.notifications,
  public.admin_roles,
  public.site_settings,
  public.audit_logs
FROM anon, authenticated;

-- Public users may only read job records; RLS limits these to published jobs.
GRANT SELECT ON TABLE public.jobs TO anon;
GRANT SELECT, INSERT, UPDATE ON TABLE public.jobs TO authenticated;

-- Authenticated users may read/update their own profile; the Auth trigger
-- creates profile rows using its protected trigger function.
GRANT SELECT, UPDATE ON TABLE public.profiles TO authenticated;

-- Company owners submit and maintain their own verification-pending records.
GRANT SELECT, INSERT, UPDATE ON TABLE public.employers TO authenticated;

-- Applicants and relevant employers may read/submit/update application rows;
-- RLS policies decide which rows are visible and mutable.
GRANT SELECT, INSERT, UPDATE ON TABLE public.job_applications TO authenticated;

-- Saved-job rows are owner-scoped and need no UPDATE privilege.
GRANT SELECT, INSERT, DELETE ON TABLE public.saved_jobs TO authenticated;

-- Users can read and mark their own notifications as read.
GRANT SELECT, UPDATE ON TABLE public.notifications TO authenticated;

-- A user can read only their own role row; role assignment is server-side.
GRANT SELECT ON TABLE public.admin_roles TO authenticated;

-- Site settings are available to authenticated administrators under RLS.
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.site_settings TO authenticated;

-- Audit history is read-only to administrators; writes remain server-side.
GRANT SELECT ON TABLE public.audit_logs TO authenticated;
