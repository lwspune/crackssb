-- 0022 — Leads from the attempts calculator (D44, amended 2026-11-30).
--
-- A visitor with no session gives a mobile number and city, with consent, before seeing results; everything they
-- entered is kept with it. The only way in is submit_lead (anon may call it); nobody but the superadmin reads the
-- table. The rules live here as well as in the app (src/eligibility/lead.ts): an Indian mobile, a city of letters,
-- a real date of birth, the form's own choices, and at most five leads from one number in a day.

CREATE TABLE public.leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  source text NOT NULL DEFAULT 'attempts-calculator' CHECK (source IN ('attempts-calculator')),
  phone text NOT NULL CHECK (phone ~ '^\+91[6-9][0-9]{9}$'),
  city text NOT NULL CHECK (char_length(city) BETWEEN 2 AND 60 AND city = btrim(city) AND city !~ '[0-9<>@/:\\]'),
  consent_text text NOT NULL CHECK (char_length(consent_text) BETWEEN 5 AND 500),
  dob date NOT NULL CHECK (dob >= DATE '1980-01-01'),
  gender text NOT NULL CHECK (gender IN ('male', 'female')),
  marital text NOT NULL CHECK (marital IN ('unmarried', 'married', 'widowed-divorced')),
  stage text NOT NULL CHECK (stage IN ('school', 'passed12', 'college', 'graduate')),
  cls smallint CHECK (cls BETWEEN 4 AND 12),
  college_year smallint CHECK (college_year BETWEEN 1 AND 5),
  degree_length smallint CHECK (degree_length IN (3, 4, 5)),
  stream text CHECK (stream IN ('pcm', 'pm', 'other')),
  degree text CHECK (degree IN ('engineering', 'bsc-physics', 'other')),
  -- The entries that came out open, as the server worked them out (ids from src/eligibility/entries.ts).
  entries_open text[] NOT NULL DEFAULT '{}' CHECK (
    cardinality(entries_open) <= 30 AND array_to_string(entries_open, ',') ~ '^([a-z0-9-]{2,20}(,[a-z0-9-]{2,20})*)?$'
  ),
  CONSTRAINT leads_stage_shape CHECK (
    (stage = 'school' AND cls IS NOT NULL AND college_year IS NULL AND degree_length IS NULL)
    OR (stage = 'college' AND cls IS NULL AND college_year IS NOT NULL AND degree_length IS NOT NULL AND college_year <= degree_length)
    OR (stage IN ('passed12', 'graduate') AND cls IS NULL AND college_year IS NULL AND degree_length IS NULL)
  )
);

CREATE INDEX leads_created_at ON public.leads (created_at DESC);
CREATE INDEX leads_phone_created_at ON public.leads (phone, created_at DESC);

ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.leads FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.leads TO authenticated;

CREATE POLICY leads_superadmin_read ON public.leads FOR SELECT TO authenticated
  USING ((SELECT private.is_superadmin()));

CREATE FUNCTION public.submit_lead(
  p_phone text, p_city text, p_consent_text text, p_dob date, p_gender text, p_marital text,
  p_stage text, p_cls smallint, p_college_year smallint, p_degree_length smallint, p_stream text, p_degree text,
  p_entries_open text[]
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF p_dob IS NULL OR p_dob >= (now() AT TIME ZONE 'Asia/Kolkata')::date THEN RAISE EXCEPTION 'bad_input'; END IF;
  IF (SELECT count(*) FROM public.leads WHERE phone = p_phone AND created_at > now() - interval '1 day') >= 5 THEN
    RAISE EXCEPTION 'rate_limited';
  END IF;
  INSERT INTO public.leads (phone, city, consent_text, dob, gender, marital, stage, cls, college_year, degree_length, stream, degree, entries_open)
  VALUES (p_phone, p_city, p_consent_text, p_dob, p_gender, p_marital, p_stage, p_cls, p_college_year, p_degree_length, p_stream, p_degree,
          coalesce(p_entries_open, '{}'));
END;
$$;

REVOKE ALL ON FUNCTION public.submit_lead(text, text, text, date, text, text, text, smallint, smallint, smallint, text, text, text[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_lead(text, text, text, date, text, text, text, smallint, smallint, smallint, text, text, text[]) TO anon, authenticated;
