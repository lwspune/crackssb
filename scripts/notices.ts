/**
 * The exam notices and sittings in the database (0026, D50): what the age-limit pages and the attempts calculator read.
 *
 *   npm run notices                                   each series' anchor sitting and its calendar dates, as live
 *   npm run notices -- --json > notice.json           the live rows as a notice file, to edit
 *   npm run notices:set -- --file notice.json         dry run: checks the file and lists what would change
 *   npm run notices:set -- --file notice.json --apply writes it (apply_notice, one transaction), reads it back and
 *                                                     refreshes the pages at once (--site to refresh another address)
 *
 * A new notice: add it under `notices`, move its series' anchor (dates, label_base, born range, read_on) and drop any
 * calendar date that is now the anchor's own. Only the series and notices given change; every replaced row is kept in
 * exam_series_history. Needs SUPABASE_SERVICE_ROLE_KEY and NOTICES_REVALIDATE_SECRET in .env.local.
 */
import { existsSync, readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { BRAND } from '../src/ui/brand.ts';
import { checkNoticeFile, toNoticeFile } from '../src/eligibility/notice-file.ts';
import { parseSeries } from '../src/eligibility/series-parse.ts';
import { SERIES_SELECT, buildEntries } from '../src/eligibility/series.ts';
import type { SeriesRow } from '../src/eligibility/series.ts';

if (existsSync('.env.local')) process.loadEnvFile('.env.local');
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY (.env.local).');
  process.exit(2);
}
const args = process.argv.slice(2);
const flag = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const service = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

async function liveRows(): Promise<SeriesRow[]> {
  const { data, error } = await service.from('exam_series').select(SERIES_SELECT).order('entry_id').order('series_id');
  if (error) throw new Error(`exam series: ${error.message}`);
  return parseSeries(data);
}

function list(rows: readonly SeriesRow[]) {
  for (const r of rows) {
    const label = r.label_template.replace('{n}', String(r.label_base));
    console.log(`${`${r.entry_id}/${r.series_id}`.padEnd(22)} ${label.padEnd(22)} apply by ${r.apply_by}  exam ${r.exam ?? '—'.padEnd(10)}  born ${r.born_from}..${r.born_to}  ${r.notice.id}${r.notified ? '' : ' (expected)'}`);
    for (const x of r.schedule) console.log(`${''.padEnd(22)} ${x.label.padEnd(22)} apply by ${x.apply_by}  exam ${x.exam ?? '—'}  (${x.source.id})`);
  }
  console.log(`${rows.length} series, as read ${rows.map((r) => r.read_on).reduce((a, b) => (a > b ? a : b))} at the latest.`);
}

async function refresh(site: string) {
  const secret = process.env.NOTICES_REVALIDATE_SECRET;
  if (!secret) {
    console.log('No NOTICES_REVALIDATE_SECRET in .env.local: the pages show the change at their next daily rebuild.');
    return;
  }
  const res = await fetch(`${site}/api/revalidate/notices`, { method: 'POST', headers: { authorization: `Bearer ${secret}` } });
  const body = await res.json().catch(() => null);
  if (res.ok && body?.ok) console.log(`Refreshed ${site}: the pages read the new sittings on their next visit.`);
  else {
    console.error(`Refresh of ${site} failed (${res.status}): the pages show the change at their next daily rebuild.`);
    process.exitCode = 1;
  }
}

const rows = await liveRows();
const file = flag('--file');
// No process.exit below: on Windows it can fire while a fetch handle is still closing, and Node asserts.
if (!file) {
  if (args.includes('--json')) console.log(JSON.stringify(toNoticeFile(rows), null, 2));
  else list(rows);
} else {
  const checked = checkNoticeFile(JSON.parse(readFileSync(file, 'utf8')), rows);
  const apply = args.includes('--apply');
  if (!checked.ok) {
    console.error(`${file}: nothing written.`);
    for (const p of checked.problems) console.error(`  ${p}`);
    process.exitCode = 1;
  } else {
    console.log(`${apply ? 'APPLY' : 'DRY RUN'}: ${checked.changes.length} change${checked.changes.length === 1 ? '' : 's'}`);
    for (const c of checked.changes) console.log(`  ${c}`);
    if (!apply) console.log('Nothing written. Re-run with --apply to write.');
    else if (checked.changes.length === 0) console.log('Nothing to write.');
    else {
      const { error } = await service.rpc('apply_notice', { p: checked.file });
      if (error) {
        console.error(`The database refused it, nothing written: ${error.message}`);
        process.exitCode = 1;
      } else {
        const after = await liveRows();
        buildEntries(after);
        console.log(`Written and read back: ${after.length} series.`);
        await refresh(flag('--site') ?? `https://${BRAND.domain}`);
      }
    }
  }
}
