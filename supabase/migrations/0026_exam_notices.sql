-- 0026 — Exam notices in the database (D50).
--
-- The dates every age-limit page and the attempts calculator use lived in src/eligibility/entries.ts, so each new
-- notice was a code change and a deploy. Now each notice, each recurring sitting's anchor (the last sitting a notice
-- published, copied as printed) and the dates an official calendar gives before a notice live here. The rules that
-- do not change with a notice (education, subjects, who may apply) stay in code.
--
-- What the unit tests checked on every copy is now a constraint: dates in order, the printed birth range equal to the
-- printed ages counted back from the day they are counted on (to the day; the oldest end may be a day later, as some
-- notices print it), and a calendar never standing in for a sitting's own notice. Anyone may read; only the service
-- role writes, through apply_notice, in one transaction. Every change or delete of a sitting is kept in
-- exam_series_history.

CREATE TABLE public.exam_notices (
  id text PRIMARY KEY CHECK (id ~ '^[a-z0-9-]{3,60}$'),
  title text NOT NULL CHECK (length(title) BETWEEN 6 AND 200),
  dated date NOT NULL,
  url text NOT NULL CHECK (url ~ '^https://(www\.upsc\.gov\.in|afcat\.edcil\.co\.in|careerairforce\.gov\.in|joinindianarmy\.nic\.in|cdnbbsr\.s3waas\.gov\.in)/'),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.exam_series (
  entry_id text NOT NULL CHECK (entry_id ~ '^[a-z0-9-]{2,40}$'),
  series_id text NOT NULL CHECK (series_id ~ '^[a-z0-9-]{2,40}$'),
  notice_id text NOT NULL REFERENCES public.exam_notices (id),
  -- False when no notice has published the anchor sitting yet: its dates follow the rule a notice states.
  notified boolean NOT NULL,
  -- The sitting's name k sittings on: '{n}' becomes label_base + label_step * k ('NDA (I) {n}', 2027, 1).
  label_template text NOT NULL CHECK (label_template LIKE '%{n}%' AND length(label_template) <= 60),
  label_base integer NOT NULL CHECK (label_base > 0),
  label_step integer NOT NULL DEFAULT 1 CHECK (label_step > 0),
  apply_from date,
  apply_by date NOT NULL,
  exam date,
  starts date NOT NULL,
  age_on date NOT NULL,
  age_min numeric(4, 1) NOT NULL,
  age_max numeric(4, 1) NOT NULL,
  born_from date NOT NULL,
  born_to date NOT NULL,
  read_on date NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (entry_id, series_id),
  CONSTRAINT exam_series_apply_order CHECK (apply_from IS NULL OR apply_from < apply_by),
  CONSTRAINT exam_series_exam_order CHECK (exam IS NULL OR (apply_by < exam AND exam < starts)),
  CONSTRAINT exam_series_starts_after_apply CHECK (apply_by < starts),
  CONSTRAINT exam_series_ages CHECK (age_min > 0 AND age_min < age_max AND age_min * 2 = trunc(age_min * 2) AND age_max * 2 = trunc(age_max * 2)),
  CONSTRAINT exam_series_youngest_as_printed CHECK (born_to = (age_on - make_interval(months => (age_min * 12)::integer))::date),
  CONSTRAINT exam_series_oldest_as_printed CHECK (
    born_from IN ((age_on - make_interval(months => (age_max * 12)::integer))::date, (age_on - make_interval(months => (age_max * 12)::integer))::date + 1)
  )
);
CREATE INDEX exam_series_notice_id_idx ON public.exam_series (notice_id);

CREATE TABLE public.exam_schedule (
  entry_id text NOT NULL,
  series_id text NOT NULL,
  label text NOT NULL,
  source_id text NOT NULL REFERENCES public.exam_notices (id),
  apply_from date,
  apply_by date NOT NULL,
  exam date,
  PRIMARY KEY (entry_id, series_id, label),
  FOREIGN KEY (entry_id, series_id) REFERENCES public.exam_series (entry_id, series_id) ON DELETE CASCADE,
  CONSTRAINT exam_schedule_apply_order CHECK (apply_from IS NULL OR apply_from < apply_by),
  CONSTRAINT exam_schedule_exam_order CHECK (exam IS NULL OR apply_by < exam)
);
CREATE INDEX exam_schedule_source_id_idx ON public.exam_schedule (source_id);

CREATE TABLE public.exam_series_history (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  entry_id text NOT NULL,
  series_id text NOT NULL,
  old_row jsonb NOT NULL,
  replaced_at timestamptz NOT NULL DEFAULT now()
);

-- The labels a calendar may date: the next three sittings after the anchor, never the anchor's own (its notice wins).
CREATE FUNCTION public.exam_schedule_label_ok(p_template text, p_base integer, p_step integer, p_label text)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT p_label IN (SELECT replace(p_template, '{n}', (p_base + p_step * k)::text) FROM generate_series(1, 3) AS k);
$$;

CREATE FUNCTION public.exam_schedule_check() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE s public.exam_series;
BEGIN
  SELECT * INTO s FROM public.exam_series WHERE entry_id = NEW.entry_id AND series_id = NEW.series_id;
  IF NOT public.exam_schedule_label_ok(s.label_template, s.label_base, s.label_step, NEW.label) THEN
    RAISE EXCEPTION 'exam_schedule: % is not one of the next three sittings after % (the anchor''s own notice wins)',
      NEW.label, replace(s.label_template, '{n}', s.label_base::text) USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER exam_schedule_check BEFORE INSERT OR UPDATE ON public.exam_schedule FOR EACH ROW EXECUTE FUNCTION public.exam_schedule_check();

CREATE FUNCTION public.exam_series_changed() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  INSERT INTO public.exam_series_history (entry_id, series_id, old_row) VALUES (OLD.entry_id, OLD.series_id, to_jsonb(OLD));
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  -- A moved anchor may not leave a calendar entry for its own sitting, or for one no longer among the next three.
  IF EXISTS (
    SELECT 1 FROM public.exam_schedule x
    WHERE x.entry_id = NEW.entry_id AND x.series_id = NEW.series_id
      AND NOT public.exam_schedule_label_ok(NEW.label_template, NEW.label_base, NEW.label_step, x.label)
  ) THEN
    RAISE EXCEPTION 'exam_series: drop the calendar dates for %/% before moving its anchor to %',
      NEW.entry_id, NEW.series_id, replace(NEW.label_template, '{n}', NEW.label_base::text) USING ERRCODE = 'check_violation';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER exam_series_changed BEFORE UPDATE OR DELETE ON public.exam_series FOR EACH ROW EXECUTE FUNCTION public.exam_series_changed();

-- One notice's changes, all or nothing: its notices (the notice, any calendar), calendar dates dropped, sittings set,
-- calendar dates set. npm run notices:set builds the payload and checks it before sending.
CREATE FUNCTION public.apply_notice(p jsonb) RETURNS void LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  INSERT INTO public.exam_notices (id, title, dated, url)
  SELECT n.id, n.title, n.dated, n.url FROM jsonb_to_recordset(coalesce(p -> 'notices', '[]')) AS n (id text, title text, dated date, url text)
  ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, dated = EXCLUDED.dated, url = EXCLUDED.url;

  DELETE FROM public.exam_schedule x
  USING jsonb_to_recordset(coalesce(p -> 'schedule_drop', '[]')) AS d (entry_id text, series_id text, label text)
  WHERE x.entry_id = d.entry_id AND x.series_id = d.series_id AND x.label = d.label;

  INSERT INTO public.exam_series (entry_id, series_id, notice_id, notified, label_template, label_base, label_step,
    apply_from, apply_by, exam, starts, age_on, age_min, age_max, born_from, born_to, read_on)
  SELECT s.entry_id, s.series_id, s.notice_id, s.notified, s.label_template, s.label_base, s.label_step,
    s.apply_from, s.apply_by, s.exam, s.starts, s.age_on, s.age_min, s.age_max, s.born_from, s.born_to, s.read_on
  FROM jsonb_to_recordset(coalesce(p -> 'series', '[]')) AS s (entry_id text, series_id text, notice_id text, notified boolean,
    label_template text, label_base integer, label_step integer, apply_from date, apply_by date, exam date, starts date,
    age_on date, age_min numeric, age_max numeric, born_from date, born_to date, read_on date)
  ON CONFLICT (entry_id, series_id) DO UPDATE SET notice_id = EXCLUDED.notice_id, notified = EXCLUDED.notified,
    label_template = EXCLUDED.label_template, label_base = EXCLUDED.label_base, label_step = EXCLUDED.label_step,
    apply_from = EXCLUDED.apply_from, apply_by = EXCLUDED.apply_by, exam = EXCLUDED.exam, starts = EXCLUDED.starts,
    age_on = EXCLUDED.age_on, age_min = EXCLUDED.age_min, age_max = EXCLUDED.age_max, born_from = EXCLUDED.born_from,
    born_to = EXCLUDED.born_to, read_on = EXCLUDED.read_on;

  INSERT INTO public.exam_schedule (entry_id, series_id, label, source_id, apply_from, apply_by, exam)
  SELECT x.entry_id, x.series_id, x.label, x.source_id, x.apply_from, x.apply_by, x.exam
  FROM jsonb_to_recordset(coalesce(p -> 'schedule_set', '[]')) AS x (entry_id text, series_id text, label text, source_id text, apply_from date, apply_by date, exam date)
  ON CONFLICT (entry_id, series_id, label) DO UPDATE SET source_id = EXCLUDED.source_id, apply_from = EXCLUDED.apply_from,
    apply_by = EXCLUDED.apply_by, exam = EXCLUDED.exam;
END $$;
REVOKE EXECUTE ON FUNCTION public.apply_notice(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_notice(jsonb) TO service_role;

ALTER TABLE public.exam_notices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_series ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_schedule ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_series_history ENABLE ROW LEVEL SECURITY;
CREATE POLICY "anyone reads notices" ON public.exam_notices FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "anyone reads sittings" ON public.exam_series FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "anyone reads calendar dates" ON public.exam_schedule FOR SELECT TO anon, authenticated USING (true);
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.exam_notices, public.exam_series, public.exam_schedule FROM anon, authenticated;
REVOKE ALL ON public.exam_series_history FROM anon, authenticated;

-- What entries.ts held on 2026-12-03 (D49), unchanged.
INSERT INTO public.exam_notices (id, title, dated, url) VALUES
  ('nta-aissee-2027', 'NTA, AISSEE-2027 Information Bulletin', '2026-11-03', 'https://cdnbbsr.s3waas.gov.in/s388a839f2f6f1427879fc33ee4acf4f66/uploads/2026/11/202611031403322790.pdf'),
  ('nta-rms-cet-2026', 'NTA, RMS CET-2026 Information Bulletin', '2026-09-23', 'https://cdnbbsr.s3waas.gov.in/s388a839f2f6f1427879fc33ee4acf4f66/uploads/2026/10/20261015369621797.pdf'),
  ('nta-rimcee-2026', 'NTA, RIMCEE-2026 Information Bulletin', '2026-09-01', 'https://cdnbbsr.s3waas.gov.in/s388a839f2f6f1427879fc33ee4acf4f66/uploads/2026/09/202609011042052466.pdf'),
  ('upsc-nda-i-2027', 'UPSC Examination Notice 3/2027-NDA-I', '2026-12-02', 'https://www.upsc.gov.in/uploads/2026/09/Notif-NDANA-I-27-Engl-02122027.pdf'),
  ('upsc-nda-ii-2026', 'UPSC Examination Notice 10/2026-NDA-II', '2026-05-20', 'https://www.upsc.gov.in/uploads/2026/06/Notif-NDA-II-2026-Engl-200526.pdf'),
  ('upsc-calendar-2027', 'UPSC Annual Calendar 2027', '2026-05-20', 'https://www.upsc.gov.in/uploads/2026/06/Calendar-Year-2027-Engl-200526.pdf'),
  ('army-tes-52', 'Indian Army, 10+2 TES-52 notification', '2024-05-13', 'https://joinindianarmy.nic.in/'),
  ('army-tes-57', 'Indian Army, 10+2 TES-57 notification', '2026-10-14', 'https://joinindianarmy.nic.in/writereaddata/Portal/NotificationPDF/NOTIFICATION_OF_TES-57.pdf'),
  ('upsc-cds-i-2027', 'UPSC Examination Notice 4/2027-CDS-I', '2026-12-02', 'https://www.upsc.gov.in/uploads/2026/09/Notif-CDSE-I-27-Engl-02122027.pdf'),
  ('upsc-cds-ii-2026', 'UPSC Examination Notice 11/2026-CDS-II', '2026-05-20', 'https://www.upsc.gov.in/uploads/2026/06/Notif-CDS-II-2026-Engl-200526-1.pdf'),
  ('iaf-afcat-01-2027', 'Indian Air Force, AFCAT 01/2027 notification', '2026-11-12', 'https://careerairforce.gov.in/sites/default/files/2026-11/Notification-for-AFCAT-2027.pdf'),
  ('iaf-afcat-02-2026', 'Indian Air Force, AFCAT 02/2026 notification', '2026-05-20', 'https://afcat.edcil.co.in/assets/images/news/AFCAT_02_2026/Notification%20for%20AFCAT%20Cycle%2002-2026.pdf');

INSERT INTO public.exam_series (entry_id, series_id, notice_id, notified, label_template, label_base, label_step, apply_from, apply_by, exam, starts, age_on, age_min, age_max, born_from, born_to, read_on) VALUES
  ('afcat-flying', 'afcat-1', 'iaf-afcat-01-2027', true, 'AFCAT 01/{n}', 2027, 1, '2026-11-12', '2026-12-11', '2027-01-31', '2028-01-01', '2028-01-01', 20, 24, '2004-01-02', '2008-01-01', '2026-11-30'),
  ('afcat-flying', 'afcat-2', 'iaf-afcat-02-2026', true, 'AFCAT 02/{n}', 2026, 1, '2026-05-20', '2026-06-19', '2026-08-08', '2027-07-01', '2027-07-01', 20, 24, '2003-07-02', '2007-07-01', '2026-11-30'),
  ('afcat-ground', 'afcat-1', 'iaf-afcat-01-2027', true, 'AFCAT 01/{n}', 2027, 1, '2026-11-12', '2026-12-11', '2027-01-31', '2028-01-01', '2028-01-01', 20, 26, '2002-01-02', '2008-01-01', '2026-11-30'),
  ('afcat-ground', 'afcat-2', 'iaf-afcat-02-2026', true, 'AFCAT 02/{n}', 2026, 1, '2026-05-20', '2026-06-19', '2026-08-08', '2027-07-01', '2027-07-01', 20, 26, '2001-07-02', '2007-07-01', '2026-11-30'),
  ('aissee-6', 'aissee', 'nta-aissee-2027', true, 'AISSEE {n}', 2027, 1, '2026-11-03', '2026-12-02', '2027-01-25', '2027-04-01', '2027-03-31', 10, 12, '2015-04-01', '2017-03-31', '2026-11-30'),
  ('aissee-9', 'aissee', 'nta-aissee-2027', true, 'AISSEE {n}', 2027, 1, '2026-11-03', '2026-12-02', '2027-01-25', '2027-04-01', '2027-03-31', 13, 15, '2012-04-01', '2014-03-31', '2026-11-30'),
  ('cds-afa', 'cds-1', 'upsc-cds-i-2027', true, 'CDS (I) {n}', 2027, 1, '2026-12-02', '2026-12-22', '2027-04-11', '2028-01-01', '2028-01-01', 20, 24, '2004-01-01', '2008-01-01', '2026-12-03'),
  ('cds-afa', 'cds-2', 'upsc-cds-ii-2026', true, 'CDS (II) {n}', 2026, 1, '2026-05-20', '2026-06-11', '2026-09-13', '2027-07-01', '2027-07-01', 20, 24, '2003-07-01', '2007-07-01', '2026-11-30'),
  ('cds-ima', 'cds-1', 'upsc-cds-i-2027', true, 'CDS (I) {n}', 2027, 1, '2026-12-02', '2026-12-22', '2027-04-11', '2028-01-01', '2028-01-01', 19, 24, '2004-01-01', '2009-01-01', '2026-12-03'),
  ('cds-ima', 'cds-2', 'upsc-cds-ii-2026', true, 'CDS (II) {n}', 2026, 1, '2026-05-20', '2026-06-11', '2026-09-13', '2027-07-01', '2027-07-01', 19, 24, '2003-07-01', '2008-07-01', '2026-11-30'),
  ('cds-ina', 'cds-1', 'upsc-cds-i-2027', true, 'CDS (I) {n}', 2027, 1, '2026-12-02', '2026-12-22', '2027-04-11', '2028-01-01', '2028-01-01', 19, 24, '2004-01-01', '2009-01-01', '2026-12-03'),
  ('cds-ina', 'cds-2', 'upsc-cds-ii-2026', true, 'CDS (II) {n}', 2026, 1, '2026-05-20', '2026-06-11', '2026-09-13', '2027-07-01', '2027-07-01', 19, 24, '2003-07-01', '2008-07-01', '2026-11-30'),
  ('cds-ota', 'cds-1', 'upsc-cds-i-2027', true, 'CDS (I) {n}', 2027, 1, '2026-12-02', '2026-12-22', '2027-04-11', '2028-04-01', '2028-01-01', 19, 25, '2003-01-01', '2009-01-01', '2026-12-03'),
  ('cds-ota', 'cds-2', 'upsc-cds-ii-2026', true, 'CDS (II) {n}', 2026, 1, '2026-05-20', '2026-06-11', '2026-09-13', '2027-10-01', '2027-07-01', 19, 25, '2002-07-01', '2008-07-01', '2026-11-30'),
  ('nda', 'nda-1', 'upsc-nda-i-2027', true, 'NDA (I) {n}', 2027, 1, '2026-12-02', '2026-12-22', '2027-04-11', '2028-01-01', '2028-01-01', 16.5, 19.5, '2008-07-01', '2011-07-01', '2026-12-03'),
  ('nda', 'nda-2', 'upsc-nda-ii-2026', true, 'NDA (II) {n}', 2026, 1, '2026-05-20', '2026-06-11', '2026-09-13', '2027-07-01', '2027-07-01', 16.5, 19.5, '2008-01-01', '2011-01-01', '2026-11-30'),
  ('rimc', 'rimc-dec', 'nta-rimcee-2026', true, 'RIMC entrance, Dec {n}', 2026, 1, '2026-09-01', '2026-09-30', '2026-12-06', '2027-07-17', '2027-07-01', 12.5, 14, '2013-07-02', '2015-01-01', '2026-11-30'),
  ('rimc', 'rimc-jun', 'nta-rimcee-2026', false, 'RIMC entrance, Jun {n}', 2027, 1, NULL, '2027-03-31', '2027-06-06', '2028-01-17', '2028-01-01', 12.5, 14, '2014-01-02', '2015-07-01', '2026-11-30'),
  ('rms-6', 'rms', 'nta-rms-cet-2026', true, 'RMS CET {n}', 2026, 1, '2026-09-23', '2026-10-20', '2026-12-13', '2027-04-01', '2027-03-31', 10, 13, '2014-04-01', '2017-03-31', '2026-11-30'),
  ('rms-9', 'rms', 'nta-rms-cet-2026', true, 'RMS CET {n}', 2026, 1, '2026-09-23', '2026-10-20', '2026-12-13', '2027-04-01', '2027-03-31', 13, 16, '2011-04-01', '2014-03-31', '2026-11-30'),
  ('tes', 'tes-jan', 'army-tes-52', true, 'TES-{n}', 52, 2, '2024-05-13', '2024-06-13', NULL, '2025-01-01', '2025-01-01', 16.5, 19.5, '2005-07-02', '2008-07-01', '2026-11-30'),
  ('tes', 'tes-jul', 'army-tes-57', true, 'TES-{n}', 57, 2, '2026-10-14', '2026-11-12', NULL, '2027-07-01', '2027-07-01', 16.5, 19.5, '2008-01-01', '2011-01-01', '2026-11-30');

INSERT INTO public.exam_schedule (entry_id, series_id, label, source_id, apply_from, apply_by, exam) VALUES
  ('cds-afa', 'cds-2', 'CDS (II) 2027', 'upsc-calendar-2027', '2027-05-12', '2027-06-01', '2027-09-19'),
  ('cds-ima', 'cds-2', 'CDS (II) 2027', 'upsc-calendar-2027', '2027-05-12', '2027-06-01', '2027-09-19'),
  ('cds-ina', 'cds-2', 'CDS (II) 2027', 'upsc-calendar-2027', '2027-05-12', '2027-06-01', '2027-09-19'),
  ('cds-ota', 'cds-2', 'CDS (II) 2027', 'upsc-calendar-2027', '2027-05-12', '2027-06-01', '2027-09-19'),
  ('nda', 'nda-2', 'NDA (II) 2027', 'upsc-calendar-2027', '2027-05-12', '2027-06-01', '2027-09-19');
