-- 0024 — A lead's name and the exam aimed for; marital status only when asked (D46).
--
-- The attempts calculator now asks the candidate's name (required) and, optionally, which exam they are aiming for.
-- Marital status is asked from Class 11, or at any class when an officer exam is the aim, and nothing is pre-chosen;
-- when it is not asked, nothing is stored. Rows from before this migration keep a null name.
-- A submit_lead taking the new fields is added beside the old one, which the deployed site still calls until the new
-- code is live; 0025 drops the old one after that deploy. Still only the service role may call either (0023).

ALTER TABLE public.leads
  ADD COLUMN name text CHECK (name IS NULL OR (char_length(name) BETWEEN 2 AND 80 AND name = btrim(name) AND name !~ '[0-9<>@/:\\]')),
  ADD COLUMN exam_interest text CHECK (exam_interest IN ('aissee', 'rms', 'rimc', 'nda', 'tes', 'cds', 'afcat')),
  ALTER COLUMN marital DROP NOT NULL;

CREATE FUNCTION public.submit_lead(
  p_name text, p_exam_interest text,
  p_phone text, p_city text, p_consent_text text, p_dob date, p_gender text, p_marital text,
  p_stage text, p_cls smallint, p_college_year smallint, p_degree_length smallint, p_stream text, p_degree text,
  p_entries_open text[]
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF p_name IS NULL THEN RAISE EXCEPTION 'bad_input'; END IF;
  IF p_dob IS NULL OR p_dob >= (now() AT TIME ZONE 'Asia/Kolkata')::date THEN RAISE EXCEPTION 'bad_input'; END IF;
  IF (SELECT count(*) FROM public.leads WHERE phone = p_phone AND created_at > now() - interval '1 day') >= 5 THEN
    RAISE EXCEPTION 'rate_limited';
  END IF;
  INSERT INTO public.leads (name, exam_interest, phone, city, consent_text, dob, gender, marital, stage, cls, college_year, degree_length, stream, degree, entries_open)
  VALUES (p_name, p_exam_interest, p_phone, p_city, p_consent_text, p_dob, p_gender, p_marital, p_stage, p_cls, p_college_year, p_degree_length, p_stream, p_degree,
          coalesce(p_entries_open, '{}'));
END;
$$;

REVOKE ALL ON FUNCTION public.submit_lead(text, text, text, text, text, date, text, text, text, smallint, smallint, smallint, text, text, text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_lead(text, text, text, text, text, date, text, text, text, smallint, smallint, smallint, text, text, text[]) TO service_role;
