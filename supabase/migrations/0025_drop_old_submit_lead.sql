-- 0025 — Drop the old submit_lead (D46).
--
-- 0024 added a submit_lead taking the candidate's name and the exam aimed for, beside the old 13-argument one the
-- deployed site still called. The D46 code went live on 2026-11-30 and a save through the new one was confirmed in
-- the leads table, so the old one goes. The 15-argument submit_lead, callable by the service role only, stays.

DROP FUNCTION public.submit_lead(text, text, text, date, text, text, text, smallint, smallint, smallint, text, text, text[]);
