'use server';

import { checkEligibility } from '@/eligibility/engine.ts';
import type { Profile } from '@/eligibility/engine.ts';
import { parseLead } from '@/eligibility/lead.ts';
import type { LeadField, LeadInput } from '@/eligibility/lead.ts';
import { loadEntries } from '@/lib/eligibility/series.ts';
import { createSupabaseAdmin } from '@/lib/supabase/admin.ts';

export type SaveLeadResult = { readonly ok: true } | { readonly ok: false; readonly field?: LeadField; readonly message: string };

const UNSAVED = 'Could not save. Check your connection and try again.';

/** Today in India, where the notices' dates are counted. */
function todayInIndia(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

/**
 * Keep a lead from the attempts calculator (D44 amended). Checked here, then by the database (0022): submit_lead is
 * the only way in, only the service role may call it (0023), so nothing skips these checks, and it limits one
 * number to five a day. The entries open are worked out here, not taken from the browser.
 * `website` is a field people never see: a bot that fills it is told it worked, and nothing is kept.
 */
export async function saveLead(input: LeadInput & { readonly website?: string }): Promise<SaveLeadResult> {
  if (input.website) return { ok: true };
  const today = todayInIndia();
  const parsed = parseLead(input, today);
  if (!parsed.ok) return { ok: false, field: parsed.field, message: parsed.message };
  const lead = parsed.lead;

  const profile: Profile = {
    dob: lead.dob,
    gender: lead.gender,
    ...(lead.marital ? { marital: lead.marital } : {}),
    stage: input.stage,
    ...(lead.stream ? { stream: lead.stream } : {}),
    ...(lead.degree ? { degree: lead.degree } : {}),
  };
  let entries;
  try {
    entries = await loadEntries();
  } catch {
    return { ok: false, message: UNSAVED };
  }
  const open = checkEligibility(profile, today, entries).filter((r) => r.sittings.length > 0).map((r) => r.entry.id);

  const { error } = await createSupabaseAdmin().rpc('submit_lead', {
    p_name: lead.name, p_exam_interest: lead.exam,
    p_phone: lead.phone, p_city: lead.city, p_consent_text: lead.consentText, p_dob: lead.dob, p_gender: lead.gender,
    p_marital: lead.marital, p_stage: lead.stage, p_cls: lead.cls, p_college_year: lead.collegeYear,
    p_degree_length: lead.degreeLength, p_stream: lead.stream, p_degree: lead.degree, p_entries_open: open,
  });
  if (error) {
    if (/rate_limited/.test(error.message)) return { ok: false, message: 'Too many tries from this number today. Try again tomorrow.' };
    console.error('submit_lead failed', { code: /bad_input/.test(error.message) ? 'bad_input' : 'network' });
    return { ok: false, message: UNSAVED };
  }
  return { ok: true };
}
