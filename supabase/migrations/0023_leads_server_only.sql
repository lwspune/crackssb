-- 0023 — Only the server keeps a lead (D44 amended).
--
-- 0022 let anyone call submit_lead through the public API, which skips the saveLead action's checks (its hidden
-- bot field among them). Now only the service role, used by that action after its checks, can call it. The table
-- itself was never writable by anyone else; the superadmin still reads it under row level security.

REVOKE EXECUTE ON FUNCTION public.submit_lead(text, text, text, date, text, text, text, smallint, smallint, smallint, text, text, text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_lead(text, text, text, date, text, text, text, smallint, smallint, smallint, text, text, text[]) TO service_role;
