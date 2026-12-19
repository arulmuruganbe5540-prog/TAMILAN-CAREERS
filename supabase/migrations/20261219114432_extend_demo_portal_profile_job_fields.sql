-- Add the extra fields used by the approved Tamilan Careers demo.
-- Existing columns and records are preserved; all additions are nullable or have safe defaults.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS marital_status text,
  ADD COLUMN IF NOT EXISTS qualification text,
  ADD COLUMN IF NOT EXISTS experience_years numeric(5,2),
  ADD COLUMN IF NOT EXISTS skills text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS job_preferences text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS passport_available boolean,
  ADD COLUMN IF NOT EXISTS resume_path text,
  ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.employers
  ADD COLUMN IF NOT EXISTS company_type text,
  ADD COLUMN IF NOT EXISTS industry text,
  ADD COLUMN IF NOT EXISTS registration_number text,
  ADD COLUMN IF NOT EXISTS contact_person text,
  ADD COLUMN IF NOT EXISTS designation text,
  ADD COLUMN IF NOT EXISTS address text,
  ADD COLUMN IF NOT EXISTS country text,
  ADD COLUMN IF NOT EXISTS founded_year integer,
  ADD COLUMN IF NOT EXISTS license_document_path text,
  ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.jobs
  ADD COLUMN IF NOT EXISTS job_subcategory text,
  ADD COLUMN IF NOT EXISTS experience_required text,
  ADD COLUMN IF NOT EXISTS work_mode text,
  ADD COLUMN IF NOT EXISTS notice_date date,
  ADD COLUMN IF NOT EXISTS exam_date date,
  ADD COLUMN IF NOT EXISTS application_fee_text text,
  ADD COLUMN IF NOT EXISTS meta_title text,
  ADD COLUMN IF NOT EXISTS meta_description text,
  ADD COLUMN IF NOT EXISTS keywords text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS image_url text,
  ADD COLUMN IF NOT EXISTS visa_details text,
  ADD COLUMN IF NOT EXISTS accommodation_provided boolean,
  ADD COLUMN IF NOT EXISTS food_provided boolean,
  ADD COLUMN IF NOT EXISTS ticket_provided boolean,
  ADD COLUMN IF NOT EXISTS agency_license_number text,
  ADD COLUMN IF NOT EXISTS source_type text,
  ADD COLUMN IF NOT EXISTS source_verified_at timestamptz,
  ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS jobs_public_category_state_end_idx
  ON public.jobs(category, state, application_end)
  WHERE status = 'published';
CREATE INDEX IF NOT EXISTS jobs_published_level_end_idx
  ON public.jobs(government_level, application_end)
  WHERE status = 'published';
