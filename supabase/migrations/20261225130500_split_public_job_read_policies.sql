-- Keep public reads separate from authenticated admin/editor visibility.
-- This prevents anon SELECT policies from invoking a SECURITY DEFINER role helper.
DROP POLICY IF EXISTS jobs_public_read ON public.jobs;
DROP POLICY IF EXISTS jobs_public_read_private_intl ON public.jobs;

CREATE POLICY jobs_anon_public_read
ON public.jobs
FOR SELECT
TO anon
USING (
  status = 'published'
  AND category IN ('government', 'private', 'international')
  AND COALESCE(published_at, created_at) <= now()
  AND (application_end IS NULL OR application_end >= CURRENT_DATE)
  AND (
    category <> 'government'
    OR COALESCE(published_at, created_at) >= now() - interval '10 days'
  )
);

CREATE POLICY jobs_authenticated_read
ON public.jobs
FOR SELECT
TO authenticated
USING (
  (
    status = 'published'
    AND category IN ('government', 'private', 'international')
    AND COALESCE(published_at, created_at) <= now()
    AND (application_end IS NULL OR application_end >= CURRENT_DATE)
    AND (
      category <> 'government'
      OR COALESCE(published_at, created_at) >= now() - interval '10 days'
    )
  )
  OR public.tc_can_manage_job(category)
  OR EXISTS (
    SELECT 1
    FROM public.employers e
    WHERE e.id = jobs.employer_id
      AND e.owner_id = (SELECT auth.uid())
  )
);

REVOKE EXECUTE ON FUNCTION public.tc_can_manage_job(text) FROM anon;
