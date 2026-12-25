-- The AI Super Admin source toggle writes to government_notice_sources.
-- Allow only authenticated Super Admins to update source enablement.
GRANT UPDATE ON TABLE public.government_notice_sources TO authenticated;

CREATE POLICY government_notice_sources_super_admin_update
ON public.government_notice_sources
FOR UPDATE TO authenticated
USING (public.tc_is_super_admin())
WITH CHECK (public.tc_is_super_admin());

-- These source/candidate queues are private administration data.
REVOKE ALL PRIVILEGES ON TABLE
  public.external_job_sources,
  public.external_job_candidates
FROM anon;

-- tc_is_admin is only needed by authenticated RLS policies.
REVOKE EXECUTE ON FUNCTION public.tc_is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.tc_is_admin() TO authenticated;
