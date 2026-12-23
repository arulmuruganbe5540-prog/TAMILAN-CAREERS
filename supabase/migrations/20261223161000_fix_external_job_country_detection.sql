-- Extract country from the job location input before it is copied to the local variable.
-- This allows explicit countries on Global-source job pages to be verified correctly.
CREATE OR REPLACE FUNCTION private.tc_publish_verified_external_candidate(p_candidate_id uuid, p_fields jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  c public.external_job_candidates%rowtype;
  s public.external_job_sources%rowtype;
  v_analysis jsonb;
  v_ai jsonb;
  v_editorial jsonb;
  v_category text;
  v_title text;
  v_company text;
  v_desc text;
  v_location text;
  v_apply text;
  v_notice text;
  v_expiry date;
  v_vacancies integer;
  v_slug text;
  v_job_id uuid;
  v_host text;
  v_source_host text;
  v_notice_date date;
  v_country_match text[];
  v_location_country text;
  v_input_country text;
  v_job_country text;
BEGIN
  SELECT * INTO c FROM public.external_job_candidates WHERE id = p_candidate_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'reason','candidate_not_found'); END IF;
  IF c.status <> 'pending' THEN RETURN jsonb_build_object('ok',false,'reason','candidate_not_pending'); END IF;

  SELECT * INTO s FROM public.external_job_sources WHERE id = c.source_id AND enabled = true;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'reason','source_not_enabled'); END IF;

  v_analysis := coalesce(c.verification->'analysis','{}'::jsonb);
  v_ai := coalesce(v_analysis->'ai_review','{}'::jsonb);
  v_editorial := coalesce(p_fields->'editorial','{}'::jsonb);

  IF (coalesce((v_analysis->>'structured')::boolean,false) IS NOT TRUE
      AND coalesce((p_fields->>'page_verified')::boolean,false) IS NOT TRUE)
     OR coalesce(v_ai->>'status','') <> 'completed'
     OR coalesce(v_ai->>'admin_recommendation','') <> 'AutoPublishEligible'
     OR coalesce((v_ai->>'confidence')::integer,0) < 95
     OR coalesce(v_ai->>'authenticity_risk','') <> 'Low'
     OR coalesce(v_ai->>'expiry_risk','') <> 'Low'
     OR jsonb_array_length(coalesce(v_ai->'scam_signals','[]'::jsonb)) > 0
     OR coalesce(v_ai->>'human_approval_required','true') <> 'false'
     OR coalesce((p_fields->>'application_link_verified')::boolean,false) IS NOT TRUE
     OR coalesce((p_fields->>'page_verified')::boolean,false) IS NOT TRUE
     OR coalesce(v_editorial->>'status','') <> 'completed'
     OR coalesce((v_editorial->>'originality_overlap_ratio')::numeric,1) > 0.08
  THEN
    RETURN jsonb_build_object('ok',false,'reason','verification_gate_not_passed');
  END IF;

  IF s.source_type NOT IN ('india_company','international_company') THEN
    RETURN jsonb_build_object('ok',false,'reason','unsupported_source_type');
  END IF;

  -- Classify by explicit job location, not by the source registry label.
  v_input_country := nullif(btrim(p_fields->>'country'),'');
  IF lower(coalesce(v_input_country,'')) IN ('global','worldwide','multiple countries','') THEN
    v_input_country := NULL;
  END IF;
  IF lower(coalesce(v_input_country,'')) = 'uk' THEN v_input_country := 'United Kingdom'; END IF;
  IF lower(coalesce(v_input_country,'')) IN ('usa','us') THEN v_input_country := 'United States'; END IF;
  IF lower(coalesce(v_input_country,'')) = 'uae' THEN v_input_country := 'United Arab Emirates'; END IF;

  v_country_match := regexp_match(coalesce(p_fields->>'location',''), '(?i)(?:/|,)[[:space:]]*(India|United Kingdom|United States|USA|US|UK|Canada|Australia|Singapore|Japan|Germany|France|Netherlands|Mexico|Ireland|United Arab Emirates|UAE|Saudi Arabia|Malaysia|Philippines|New Zealand|South Africa|Brazil|Poland|Spain|Italy|Sweden|Switzerland|Hong Kong|China|Indonesia|Thailand|Vietnam|Pakistan)[[:space:]]*;
  v_location_country := CASE WHEN v_country_match IS NULL THEN NULL ELSE v_country_match[1] END;
  IF lower(coalesce(v_location_country,'')) = 'uk' THEN v_location_country := 'United Kingdom'; END IF;
  IF lower(coalesce(v_location_country,'')) IN ('usa','us') THEN v_location_country := 'United States'; END IF;
  IF lower(coalesce(v_location_country,'')) = 'uae' THEN v_location_country := 'United Arab Emirates'; END IF;

  IF v_input_country IS NOT NULL AND v_location_country IS NOT NULL
     AND lower(v_input_country) <> lower(v_location_country) THEN
    RETURN jsonb_build_object('ok',false,'reason','location_country_conflicts_with_extracted_country');
  END IF;

  v_job_country := coalesce(v_location_country,v_input_country);
  IF v_job_country IS NULL THEN
    RETURN jsonb_build_object('ok',false,'reason','job_country_not_explicitly_verified');
  END IF;

  v_category := CASE WHEN lower(v_job_country) = 'india'
                     THEN 'private' ELSE 'international' END;

  v_title := nullif(btrim(p_fields->>'title'),'');
  v_company := nullif(btrim(p_fields->>'company'),'');
  v_desc := nullif(btrim(p_fields->>'description'),'');
  v_location := nullif(btrim(p_fields->>'location'),'');
  v_apply := nullif(btrim(p_fields->>'application_url'),'');

  IF v_title IS NULL OR length(v_title) < 8
     OR v_company IS NULL
     OR v_desc IS NULL OR length(v_desc) < 300
     OR v_location IS NULL
     OR nullif(btrim(p_fields->>'employment_type'),'') IS NULL
     OR v_apply IS NULL
     OR v_apply !~ '^https://[^[:space:]]+$'
     OR c.official_url !~ '^https://[^[:space:]]+$'
  THEN
    RETURN jsonb_build_object('ok',false,'reason','essential_job_facts_missing');
  END IF;

  -- Salary, vacancy count, education, posting date, and closing date are optional
  -- only when absent from the employer's own page; they are never guessed.
  IF nullif(btrim(p_fields->>'valid_through'),'') IS NOT NULL THEN
    BEGIN
      v_expiry := (p_fields->>'valid_through')::timestamptz::date;
      IF v_expiry < current_date THEN
        RETURN jsonb_build_object('ok',false,'reason','expired_or_invalid_deadline');
      END IF;
    EXCEPTION WHEN others THEN
      RETURN jsonb_build_object('ok',false,'reason','invalid_closing_date');
    END;
  END IF;

  IF nullif(btrim(p_fields->>'date_posted'),'') IS NOT NULL THEN
    BEGIN
      v_notice_date := (p_fields->>'date_posted')::date;
      IF v_notice_date > current_date THEN
        RETURN jsonb_build_object('ok',false,'reason','future_post_date');
      END IF;
    EXCEPTION WHEN others THEN
      RETURN jsonb_build_object('ok',false,'reason','invalid_posted_date');
    END;
  END IF;

  IF nullif(btrim(p_fields->>'vacancies'),'') IS NOT NULL THEN
    IF (p_fields->>'vacancies') !~ '^\d+$' THEN
      RETURN jsonb_build_object('ok',false,'reason','invalid_vacancy_count');
    END IF;
    v_vacancies := (p_fields->>'vacancies')::integer;
    IF v_vacancies < 1 THEN
      RETURN jsonb_build_object('ok',false,'reason','zero_or_invalid_vacancy_count');
    END IF;
  END IF;

  v_host := lower(substring(v_apply from '^https://([^/:?#]+)'));
  v_source_host := lower(substring(s.base_url from '^https://([^/:?#]+)'));
  IF v_host IS NULL OR v_source_host IS NULL OR NOT (
    v_host = v_source_host OR v_host LIKE '%.' || v_source_host OR
    (s.source_name IN ('Cognizant India Careers','Cognizant Global Careers')
      AND v_host IN ('talent.cognizant.com','cognizant.taleo.net'))
  ) THEN
    RETURN jsonb_build_object('ok',false,'reason','apply_url_not_same_approved_official_host');
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.jobs
    WHERE official_notification_url = c.official_url
       OR official_apply_url = v_apply
       OR (category = v_category AND lower(coalesce(title,'')) = lower(v_title)
           AND lower(coalesce(organization,'')) = lower(v_company))
  ) THEN
    UPDATE public.external_job_candidates
      SET status = 'duplicate', updated_at = now()
      WHERE id = c.id;
    RETURN jsonb_build_object('ok',true,'duplicate',true);
  END IF;

  v_slug := trim(both '-' from regexp_replace(lower(v_title || '-' || v_company), '[^a-z0-9]+','-','g'));
  v_slug := left(v_slug,120) || '-' || substr(replace(gen_random_uuid()::text,'-',''),1,8);

  INSERT INTO public.jobs (
    title, slug, category, organization, description, vacancies, salary_text, qualification,
    experience_required, location, state, country, employment_type, application_end, notice_date,
    official_notification_url, official_apply_url, source_url, application_method, status,
    published_at, source_type, source_verified_at, meta_title, meta_description, metadata
  ) VALUES (
    v_title, v_slug, v_category, v_company, v_desc, v_vacancies,
    nullif(btrim(coalesce(p_fields->>'salary_text','')),''),
    nullif(btrim(p_fields->>'education'),''),
    nullif(btrim(p_fields->>'experience'),''),
    v_location,
    nullif(btrim(p_fields->>'region'),''),
    v_job_country,
    nullif(btrim(p_fields->>'employment_type'),''),
    v_expiry, v_notice_date,
    c.official_url, v_apply, c.official_url,
    'Apply online through the verified official employer application link',
    'published', now(), 'official_company_career_page', now(),
    left(v_title,160), left(v_desc,300),
    jsonb_build_object(
      'external_candidate_id',c.id,
      'source_name',s.source_name,
      'verified_fields',p_fields,
      'auto_published',true,
      'optional_facts_not_disclosed',jsonb_strip_nulls(jsonb_build_object(
        'vacancy_count', CASE WHEN v_vacancies IS NULL THEN true END,
        'salary', CASE WHEN nullif(btrim(p_fields->>'salary_text'),'') IS NULL THEN true END,
        'education', CASE WHEN nullif(btrim(p_fields->>'education'),'') IS NULL THEN true END,
        'closing_date', CASE WHEN v_expiry IS NULL THEN true END
      ))
    )
  ) RETURNING id INTO v_job_id;

  UPDATE public.external_job_candidates
    SET status = 'published', published_job_id = v_job_id, updated_at = now()
    WHERE id = c.id;

  RETURN jsonb_build_object('ok',true,'published',true,'job_id',v_job_id,'category',v_category);
END;
$function$
);
  v_location_country := CASE WHEN v_country_match IS NULL THEN NULL ELSE v_country_match[1] END;
  IF lower(coalesce(v_location_country,'')) = 'uk' THEN v_location_country := 'United Kingdom'; END IF;
  IF lower(coalesce(v_location_country,'')) IN ('usa','us') THEN v_location_country := 'United States'; END IF;
  IF lower(coalesce(v_location_country,'')) = 'uae' THEN v_location_country := 'United Arab Emirates'; END IF;

  IF v_input_country IS NOT NULL AND v_location_country IS NOT NULL
     AND lower(v_input_country) <> lower(v_location_country) THEN
    RETURN jsonb_build_object('ok',false,'reason','location_country_conflicts_with_extracted_country');
  END IF;

  v_job_country := coalesce(v_location_country,v_input_country);
  IF v_job_country IS NULL THEN
    RETURN jsonb_build_object('ok',false,'reason','job_country_not_explicitly_verified');
  END IF;

  v_category := CASE WHEN lower(v_job_country) = 'india'
                     THEN 'private' ELSE 'international' END;

  v_title := nullif(btrim(p_fields->>'title'),'');
  v_company := nullif(btrim(p_fields->>'company'),'');
  v_desc := nullif(btrim(p_fields->>'description'),'');
  v_location := nullif(btrim(p_fields->>'location'),'');
  v_apply := nullif(btrim(p_fields->>'application_url'),'');

  IF v_title IS NULL OR length(v_title) < 8
     OR v_company IS NULL
     OR v_desc IS NULL OR length(v_desc) < 300
     OR v_location IS NULL
     OR nullif(btrim(p_fields->>'employment_type'),'') IS NULL
     OR v_apply IS NULL
     OR v_apply !~ '^https://[^[:space:]]+$'
     OR c.official_url !~ '^https://[^[:space:]]+$'
  THEN
    RETURN jsonb_build_object('ok',false,'reason','essential_job_facts_missing');
  END IF;

  -- Salary, vacancy count, education, posting date, and closing date are optional
  -- only when absent from the employer's own page; they are never guessed.
  IF nullif(btrim(p_fields->>'valid_through'),'') IS NOT NULL THEN
    BEGIN
      v_expiry := (p_fields->>'valid_through')::timestamptz::date;
      IF v_expiry < current_date THEN
        RETURN jsonb_build_object('ok',false,'reason','expired_or_invalid_deadline');
      END IF;
    EXCEPTION WHEN others THEN
      RETURN jsonb_build_object('ok',false,'reason','invalid_closing_date');
    END;
  END IF;

  IF nullif(btrim(p_fields->>'date_posted'),'') IS NOT NULL THEN
    BEGIN
      v_notice_date := (p_fields->>'date_posted')::date;
      IF v_notice_date > current_date THEN
        RETURN jsonb_build_object('ok',false,'reason','future_post_date');
      END IF;
    EXCEPTION WHEN others THEN
      RETURN jsonb_build_object('ok',false,'reason','invalid_posted_date');
    END;
  END IF;

  IF nullif(btrim(p_fields->>'vacancies'),'') IS NOT NULL THEN
    IF (p_fields->>'vacancies') !~ '^\d+$' THEN
      RETURN jsonb_build_object('ok',false,'reason','invalid_vacancy_count');
    END IF;
    v_vacancies := (p_fields->>'vacancies')::integer;
    IF v_vacancies < 1 THEN
      RETURN jsonb_build_object('ok',false,'reason','zero_or_invalid_vacancy_count');
    END IF;
  END IF;

  v_host := lower(substring(v_apply from '^https://([^/:?#]+)'));
  v_source_host := lower(substring(s.base_url from '^https://([^/:?#]+)'));
  IF v_host IS NULL OR v_source_host IS NULL OR NOT (
    v_host = v_source_host OR v_host LIKE '%.' || v_source_host OR
    (s.source_name IN ('Cognizant India Careers','Cognizant Global Careers')
      AND v_host IN ('talent.cognizant.com','cognizant.taleo.net'))
  ) THEN
    RETURN jsonb_build_object('ok',false,'reason','apply_url_not_same_approved_official_host');
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.jobs
    WHERE official_notification_url = c.official_url
       OR official_apply_url = v_apply
       OR (category = v_category AND lower(coalesce(title,'')) = lower(v_title)
           AND lower(coalesce(organization,'')) = lower(v_company))
  ) THEN
    UPDATE public.external_job_candidates
      SET status = 'duplicate', updated_at = now()
      WHERE id = c.id;
    RETURN jsonb_build_object('ok',true,'duplicate',true);
  END IF;

  v_slug := trim(both '-' from regexp_replace(lower(v_title || '-' || v_company), '[^a-z0-9]+','-','g'));
  v_slug := left(v_slug,120) || '-' || substr(replace(gen_random_uuid()::text,'-',''),1,8);

  INSERT INTO public.jobs (
    title, slug, category, organization, description, vacancies, salary_text, qualification,
    experience_required, location, state, country, employment_type, application_end, notice_date,
    official_notification_url, official_apply_url, source_url, application_method, status,
    published_at, source_type, source_verified_at, meta_title, meta_description, metadata
  ) VALUES (
    v_title, v_slug, v_category, v_company, v_desc, v_vacancies,
    nullif(btrim(coalesce(p_fields->>'salary_text','')),''),
    nullif(btrim(p_fields->>'education'),''),
    nullif(btrim(p_fields->>'experience'),''),
    v_location,
    nullif(btrim(p_fields->>'region'),''),
    v_job_country,
    nullif(btrim(p_fields->>'employment_type'),''),
    v_expiry, v_notice_date,
    c.official_url, v_apply, c.official_url,
    'Apply online through the verified official employer application link',
    'published', now(), 'official_company_career_page', now(),
    left(v_title,160), left(v_desc,300),
    jsonb_build_object(
      'external_candidate_id',c.id,
      'source_name',s.source_name,
      'verified_fields',p_fields,
      'auto_published',true,
      'optional_facts_not_disclosed',jsonb_strip_nulls(jsonb_build_object(
        'vacancy_count', CASE WHEN v_vacancies IS NULL THEN true END,
        'salary', CASE WHEN nullif(btrim(p_fields->>'salary_text'),'') IS NULL THEN true END,
        'education', CASE WHEN nullif(btrim(p_fields->>'education'),'') IS NULL THEN true END,
        'closing_date', CASE WHEN v_expiry IS NULL THEN true END
      ))
    )
  ) RETURNING id INTO v_job_id;

  UPDATE public.external_job_candidates
    SET status = 'published', published_job_id = v_job_id, updated_at = now()
    WHERE id = c.id;

  RETURN jsonb_build_object('ok',true,'published',true,'job_id',v_job_id,'category',v_category);
END;
$function$

