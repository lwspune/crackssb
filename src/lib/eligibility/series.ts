import { createClient } from '@supabase/supabase-js';
import type { Entry } from '@/eligibility/entries.ts';
import { parseSeries } from '@/eligibility/series-parse.ts';
import { SERIES_SELECT, buildEntries } from '@/eligibility/series.ts';
import type { SeriesRow } from '@/eligibility/series.ts';

/**
 * The exam sittings from the database (0026, D50), for the age-limit pages, the attempts calculator and the lead check.
 * A public read with no cookies, so the pages stay static: Next caches it for a day under NOTICES_TAG, and
 * `npm run notices:set -- --apply` expires that tag at once (src/app/api/revalidate/notices).
 */

export const NOTICES_TAG = 'exam-notices';
const DAY = 86_400;

function publicClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (input, init) => fetch(input, { ...init, next: { revalidate: DAY, tags: [NOTICES_TAG] } } as RequestInit) },
  });
}

export async function loadSeries(): Promise<SeriesRow[]> {
  const { data, error } = await publicClient().from('exam_series').select(SERIES_SELECT).order('entry_id').order('series_id');
  if (error) {
    console.error('exam series: load failed', error.message);
    throw new Error(`exam series: ${error.message}`);
  }
  return parseSeries(data);
}

export async function loadEntries(): Promise<Entry[]> {
  return buildEntries(await loadSeries());
}
