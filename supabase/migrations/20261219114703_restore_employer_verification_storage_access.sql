CREATE TABLE IF NOT EXISTS public.employer_verification_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employer_id uuid NOT NULL REFERENCES public.employers(id) ON DELETE CASCADE,
  submitted_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','under_review','more_information','verified','rejected')),
  documents jsonb NOT NULL DEFAULT '{}'::jsonb,
  reviewer_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewer_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS employer_verification_requests_employer_created_idx
  ON public.employer_verification_requests(employer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS employer_verification_requests_status_created_idx
  ON public.employer_verification_requests(status, created_at DESC);

ALTER TABLE public.employer_verification_requests ENABLE ROW LEVEL SECURITY;

REVOKE ALL PRIVILEGES ON TABLE public.employer_verification_requests FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.employer_verification_requests TO authenticated;

DROP POLICY IF EXISTS employer_verification_requests_select ON public.employer_verification_requests;
CREATE POLICY employer_verification_requests_select
ON public.employer_verification_requests FOR SELECT TO authenticated
USING (
  public.tc_is_admin()
  OR EXISTS (
    SELECT 1 FROM public.employers e
    WHERE e.id = employer_verification_requests.employer_id
      AND e.owner_id = (SELECT auth.uid())
  )
);

DROP POLICY IF EXISTS employer_verification_requests_insert ON public.employer_verification_requests;
CREATE POLICY employer_verification_requests_insert
ON public.employer_verification_requests FOR INSERT TO authenticated
WITH CHECK (
  submitted_by = (SELECT auth.uid())
  AND status = 'pending'
  AND EXISTS (
    SELECT 1 FROM public.employers e
    WHERE e.id = employer_verification_requests.employer_id
      AND e.owner_id = (SELECT auth.uid())
      AND e.verification_status = 'pending'
  )
);

DROP POLICY IF EXISTS employer_verification_requests_update ON public.employer_verification_requests;
CREATE POLICY employer_verification_requests_update
ON public.employer_verification_requests FOR UPDATE TO authenticated
USING (
  public.tc_is_admin()
  OR (
    submitted_by = (SELECT auth.uid())
    AND status IN ('pending','under_review','more_information')
    AND EXISTS (
      SELECT 1 FROM public.employers e
      WHERE e.id = employer_verification_requests.employer_id
        AND e.owner_id = (SELECT auth.uid())
    )
  )
)
WITH CHECK (
  public.tc_is_admin()
  OR (
    submitted_by = (SELECT auth.uid())
    AND status IN ('pending','under_review','more_information')
    AND EXISTS (
      SELECT 1 FROM public.employers e
      WHERE e.id = employer_verification_requests.employer_id
        AND e.owner_id = (SELECT auth.uid())
    )
  )
);

CREATE OR REPLACE FUNCTION private.guard_employer_verification_request_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
BEGIN
  IF (SELECT auth.uid()) IS NULL OR public.tc_is_admin() THEN
    RETURN NEW;
  END IF;

  IF OLD.submitted_by = (SELECT auth.uid()) THEN
    IF NEW.employer_id IS DISTINCT FROM OLD.employer_id
       OR NEW.submitted_by IS DISTINCT FROM OLD.submitted_by
       OR NEW.status IS DISTINCT FROM OLD.status
       OR NEW.reviewer_id IS DISTINCT FROM OLD.reviewer_id
       OR NEW.reviewer_notes IS DISTINCT FROM OLD.reviewer_notes
       OR NEW.created_at IS DISTINCT FROM OLD.created_at
       OR NEW.id IS DISTINCT FROM OLD.id THEN
      RAISE EXCEPTION 'Company verification status and reviewer fields are admin-controlled'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Not authorized to update this verification request'
    USING ERRCODE = '42501';
END;
$function$;

DROP TRIGGER IF EXISTS guard_employer_verification_request_update
  ON public.employer_verification_requests;
CREATE TRIGGER guard_employer_verification_request_update
BEFORE UPDATE ON public.employer_verification_requests
FOR EACH ROW
EXECUTE FUNCTION private.guard_employer_verification_request_update();

DROP TRIGGER IF EXISTS employer_verification_requests_updated_at
  ON public.employer_verification_requests;
CREATE TRIGGER employer_verification_requests_updated_at
BEFORE UPDATE ON public.employer_verification_requests
FOR EACH ROW
EXECUTE FUNCTION public.tc_set_updated_at();

CREATE OR REPLACE FUNCTION private.tc_can_access_company_verification(
  p_company_id uuid,
  p_user_id uuid,
  p_request_id uuid,
  p_require_open boolean DEFAULT false
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT
    (SELECT auth.uid()) IS NOT NULL
    AND p_user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.employers e
      JOIN public.employer_verification_requests r ON r.employer_id = e.id
      WHERE e.id = p_company_id
        AND e.owner_id = (SELECT auth.uid())
        AND r.id = p_request_id
        AND r.submitted_by = (SELECT auth.uid())
        AND (
          NOT coalesce(p_require_open, false)
          OR r.status IN ('pending', 'under_review', 'more_information')
        )
    );
$function$;

DROP POLICY IF EXISTS "Super admins read verification files" ON storage.objects;
CREATE POLICY "Super admins read verification files"
ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'company-verification' AND public.tc_is_admin());
