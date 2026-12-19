-- Applicants may only withdraw active applications.
-- Employers may move applications through review states.
-- Administrators and trusted server-side operations retain their authorized workflows.
REVOKE UPDATE ON TABLE public.job_applications FROM authenticated;
GRANT UPDATE (status) ON TABLE public.job_applications TO authenticated;

CREATE OR REPLACE FUNCTION private.guard_job_application_status_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_user_id uuid := (select auth.uid());
BEGIN
  IF v_user_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF public.tc_is_admin() THEN
    RETURN NEW;
  END IF;

  IF NEW.applicant_id IS DISTINCT FROM OLD.applicant_id
     OR NEW.job_id IS DISTINCT FROM OLD.job_id
     OR NEW.cover_note IS DISTINCT FROM OLD.cover_note
     OR NEW.resume_path IS DISTINCT FROM OLD.resume_path
     OR NEW.created_at IS DISTINCT FROM OLD.created_at
     OR NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'Application details cannot be changed through this operation'
      USING ERRCODE = '42501';
  END IF;

  IF OLD.applicant_id = v_user_id THEN
    IF NEW.status <> 'withdrawn'
       OR OLD.status NOT IN ('submitted', 'reviewing') THEN
      RAISE EXCEPTION 'Applicants may only withdraw an active application'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.jobs AS j
    JOIN public.employers AS e ON e.id = j.employer_id
    WHERE j.id = OLD.job_id
      AND e.owner_id = v_user_id
  ) THEN
    IF OLD.status NOT IN ('submitted', 'reviewing', 'shortlisted')
       OR NEW.status NOT IN ('reviewing', 'shortlisted', 'rejected', 'selected') THEN
      RAISE EXCEPTION 'Employer application status transition is not allowed'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Not authorized to update this application'
    USING ERRCODE = '42501';
END;
$function$;

DROP TRIGGER IF EXISTS guard_job_application_status_update
  ON public.job_applications;
CREATE TRIGGER guard_job_application_status_update
BEFORE UPDATE ON public.job_applications
FOR EACH ROW
EXECUTE FUNCTION private.guard_job_application_status_update();
