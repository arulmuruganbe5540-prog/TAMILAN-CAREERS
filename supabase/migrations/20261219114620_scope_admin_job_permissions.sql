CREATE OR REPLACE FUNCTION public.tc_is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.admin_roles
    WHERE user_id = (SELECT auth.uid())
      AND role IN ('super_admin', 'admin')
  );
$function$;

CREATE OR REPLACE FUNCTION public.tc_can_manage_job(p_category text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.admin_roles
    WHERE user_id = (SELECT auth.uid())
      AND (
        role IN ('super_admin', 'admin')
        OR (role = 'govt_editor' AND p_category = 'government')
        OR (role = 'job_editor' AND p_category IN ('private', 'international'))
      )
  );
$function$;

DROP POLICY IF EXISTS employers_select ON public.employers;
CREATE POLICY employers_select ON public.employers
FOR SELECT TO authenticated
USING (owner_id = (SELECT auth.uid()) OR public.tc_is_admin());

DROP POLICY IF EXISTS employers_update ON public.employers;
CREATE POLICY employers_update ON public.employers
FOR UPDATE TO authenticated
USING (owner_id = (SELECT auth.uid()) OR public.tc_is_admin())
WITH CHECK (
  public.tc_is_admin()
  OR (owner_id = (SELECT auth.uid()) AND verification_status = 'pending')
);

DROP POLICY IF EXISTS jobs_employer_insert ON public.jobs;
CREATE POLICY jobs_employer_insert ON public.jobs
FOR INSERT TO authenticated
WITH CHECK (
  created_by = (SELECT auth.uid())
  AND (
    public.tc_can_manage_job(category)
    OR (
      status IN ('draft', 'pending')
      AND EXISTS (
        SELECT 1 FROM public.employers e
        WHERE e.id = jobs.employer_id
          AND e.owner_id = (SELECT auth.uid())
          AND e.verification_status = 'verified'
      )
    )
  )
);

DROP POLICY IF EXISTS jobs_employer_update ON public.jobs;
CREATE POLICY jobs_employer_update ON public.jobs
FOR UPDATE TO authenticated
USING (
  public.tc_can_manage_job(category)
  OR EXISTS (
    SELECT 1 FROM public.employers e
    WHERE e.id = jobs.employer_id
      AND e.owner_id = (SELECT auth.uid())
  )
)
WITH CHECK (
  public.tc_can_manage_job(category)
  OR (
    status IN ('draft', 'pending')
    AND EXISTS (
      SELECT 1 FROM public.employers e
      WHERE e.id = jobs.employer_id
        AND e.owner_id = (SELECT auth.uid())
        AND e.verification_status = 'verified'
    )
  )
);

DROP POLICY IF EXISTS jobs_public_read ON public.jobs;
CREATE POLICY jobs_public_read ON public.jobs
FOR SELECT TO anon, authenticated
USING (
  status = 'published'
  OR public.tc_can_manage_job(category)
  OR EXISTS (
    SELECT 1 FROM public.employers e
    WHERE e.id = jobs.employer_id
      AND e.owner_id = (SELECT auth.uid())
  )
);
