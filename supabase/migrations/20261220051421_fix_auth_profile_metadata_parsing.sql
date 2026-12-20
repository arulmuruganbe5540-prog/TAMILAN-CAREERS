-- Correct profile metadata parsing for newly registered Auth users.
-- Keep the existing trigger and profile schema; no user rows are modified.
CREATE OR REPLACE FUNCTION public.tc_handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_dob text := coalesce(v_meta->>'date_of_birth', v_meta->>'dob', '');
  v_dob_date date;
  v_experience text := coalesce(v_meta->>'experience_years', v_meta->>'exp', '');
  v_skills jsonb := coalesce(v_meta->'skills', '[]'::jsonb);
  v_preferences jsonb := coalesce(v_meta->'job_preferences', v_meta->'pref', '[]'::jsonb);
  v_passport text := lower(coalesce(v_meta->>'passport_available', v_meta->>'passport', ''));
BEGIN
  IF v_dob ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN
    BEGIN
      v_dob_date := v_dob::date;
    EXCEPTION WHEN others THEN
      v_dob_date := NULL;
    END;
  END IF;

  INSERT INTO public.profiles(
    id, full_name, phone, city, state, date_of_birth, gender,
    marital_status, qualification, experience_years, skills,
    job_preferences, passport_available, metadata
  )
  VALUES (
    new.id,
    coalesce(v_meta->>'full_name', v_meta->>'name', ''),
    nullif(coalesce(v_meta->>'phone', v_meta->>'mobile', ''), ''),
    nullif(v_meta->>'city', ''),
    nullif(v_meta->>'state', ''),
    v_dob_date,
    nullif(v_meta->>'gender', ''),
    nullif(v_meta->>'marital_status', ''),
    nullif(coalesce(v_meta->>'qualification', v_meta->>'qual', ''), ''),
    CASE
      WHEN v_experience ~ '^[0-9]{1,3}([.][0-9]{1,2})?$'
      THEN v_experience::numeric(5,2)
      ELSE NULL
    END,
    CASE
      WHEN jsonb_typeof(v_skills) = 'array'
      THEN ARRAY(SELECT jsonb_array_elements_text(v_skills))
      WHEN nullif(v_meta->>'skills', '') IS NOT NULL
      THEN regexp_split_to_array(v_meta->>'skills', '[[:space:]]*,[[:space:]]*')
      ELSE '{}'::text[]
    END,
    CASE
      WHEN jsonb_typeof(v_preferences) = 'array'
      THEN ARRAY(SELECT jsonb_array_elements_text(v_preferences))
      WHEN nullif(v_meta->>'job_preferences', '') IS NOT NULL
      THEN regexp_split_to_array(v_meta->>'job_preferences', '[[:space:]]*,[[:space:]]*')
      ELSE '{}'::text[]
    END,
    CASE
      WHEN v_passport IN ('yes','true','1','உள்ளது') THEN true
      WHEN v_passport IN ('no','false','0','இல்லை') THEN false
      ELSE NULL
    END,
    jsonb_strip_nulls(jsonb_build_object(
      'registration_source', 'website',
      'qualification_raw', coalesce(v_meta->>'qualification', v_meta->>'qual'),
      'experience_raw', v_experience,
      'passport_raw', v_passport
    ))
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN new;
END;
$function$;
