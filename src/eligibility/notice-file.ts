import { z } from 'zod';
import { addDays, isIsoDate, yearsBefore } from './dates.ts';
import { ENTRY_RULES } from './entries.ts';
import type { EntryRules } from './entries.ts';
import type { SeriesRow } from './series.ts';

/**
 * A notice file: what `npm run notices:set` sends to apply_notice (0026, D50), in the database's own column names.
 * `npm run notices -- --json` writes the live rows in this shape to start from. checkNoticeFile names every mistake
 * the database would refuse, before anything is sent, and lists what would change. The database still decides.
 * Relative imports only: the script loads it under plain Node.
 */

const date = z.string().refine(isIsoDate, 'not a calendar date (YYYY-MM-DD)');

/** The hosts a notice may come from (the database checks the same, exam_notices.url). */
export const OFFICIAL_URL = /^https:\/\/(www\.upsc\.gov\.in|afcat\.edcil\.co\.in|careerairforce\.gov\.in|joinindianarmy\.nic\.in|cdnbbsr\.s3waas\.gov\.in)\//;

const FileNotice = z.object({ id: z.string().regex(/^[a-z0-9-]{3,60}$/), title: z.string().min(6).max(200), dated: date, url: z.string() });

const FileSeriesSchema = z.object({
  entry_id: z.string().min(2),
  series_id: z.string().min(2),
  notice_id: z.string(),
  notified: z.boolean(),
  label_template: z.string().includes('{n}'),
  label_base: z.number().int().positive(),
  label_step: z.number().int().positive(),
  apply_from: date.nullable(),
  apply_by: date,
  exam: date.nullable(),
  starts: date,
  age_on: date,
  age_min: z.number().positive().multipleOf(0.5),
  age_max: z.number().positive().multipleOf(0.5),
  born_from: date,
  born_to: date,
  read_on: date,
});

const FileSchedule = z.object({
  entry_id: z.string(), series_id: z.string(), label: z.string().min(1), source_id: z.string(),
  apply_from: date.nullable(), apply_by: date, exam: date.nullable(),
});

const FileDrop = z.object({ entry_id: z.string(), series_id: z.string(), label: z.string() });

const NoticeFileSchema = z.object({
  notices: z.array(FileNotice).optional(),
  series: z.array(FileSeriesSchema).optional(),
  schedule_set: z.array(FileSchedule).optional(),
  schedule_drop: z.array(FileDrop).optional(),
});

export type FileSeries = z.infer<typeof FileSeriesSchema>;
export type NoticeFile = z.infer<typeof NoticeFileSchema>;

/** The live rows as a notice file: everything, so a change is an edit of what is there. */
export function toNoticeFile(rows: readonly SeriesRow[]): Required<Omit<NoticeFile, 'schedule_drop'>> {
  const notices = new Map<string, { id: string; title: string; dated: string; url: string }>();
  for (const r of rows) {
    notices.set(r.notice.id, { ...r.notice });
    for (const x of r.schedule) notices.set(x.source.id, { ...x.source });
  }
  return {
    notices: [...notices.values()].sort((a, b) => (a.id < b.id ? -1 : 1)),
    series: rows.map((r) => ({
      entry_id: r.entry_id, series_id: r.series_id, notice_id: r.notice.id, notified: r.notified,
      label_template: r.label_template, label_base: r.label_base, label_step: r.label_step,
      apply_from: r.apply_from, apply_by: r.apply_by, exam: r.exam, starts: r.starts, age_on: r.age_on,
      age_min: r.age_min, age_max: r.age_max, born_from: r.born_from, born_to: r.born_to, read_on: r.read_on,
    })),
    schedule_set: rows.flatMap((r) =>
      r.schedule.map((x) => ({ entry_id: r.entry_id, series_id: r.series_id, label: x.label, source_id: x.source.id, apply_from: x.apply_from, apply_by: x.apply_by, exam: x.exam })),
    ),
  };
}

type Checked = { ok: true; file: NoticeFile; changes: string[] } | { ok: false; problems: string[] };

const key = (e: string, s: string) => `${e}/${s}`;
const SERIES_FIELDS = ['notice_id', 'notified', 'label_template', 'label_base', 'label_step', 'apply_from', 'apply_by', 'exam', 'starts', 'age_on', 'age_min', 'age_max', 'born_from', 'born_to', 'read_on'] as const;

/** Every mistake in the file, or what it would change against the live rows. */
export function checkNoticeFile(raw: unknown, live: readonly SeriesRow[], rules: readonly EntryRules[] = ENTRY_RULES): Checked {
  const parsed = NoticeFileSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, problems: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) };
  const file = parsed.data;
  const { notices = [], series = [], schedule_set: set = [], schedule_drop: drop = [] } = file;
  if (notices.length + series.length + set.length + drop.length === 0) {
    return { ok: false, problems: ['the file changes nothing: give notices, series, schedule_set or schedule_drop'] };
  }

  const problems: string[] = [];
  const changes: string[] = [];

  const liveSeries = new Map(live.map((r) => [key(r.entry_id, r.series_id), r]));
  const liveNotices = new Map(live.flatMap((r) => [r.notice, ...r.schedule.map((x) => x.source)]).map((n) => [n.id, n]));
  const noticeIds = new Set([...liveNotices.keys(), ...notices.map((n) => n.id)]);
  const known = new Set(rules.map((e) => e.id));

  for (const n of notices) {
    if (!OFFICIAL_URL.test(n.url)) problems.push(`notice ${n.id}: ${n.url} is not on an official site (UPSC, NTA, IAF, Army)`);
    const was = liveNotices.get(n.id);
    if (!was) changes.push(`notice ${n.id}: new`);
    else for (const f of ['title', 'dated', 'url'] as const) if (was[f] !== n[f]) changes.push(`notice ${n.id} ${f}: ${was[f]} -> ${n[f]}`);
  }

  // The series as they would stand after the file: what each schedule label is checked against.
  const after = new Map<string, Pick<FileSeries, 'label_template' | 'label_base' | 'label_step'>>(liveSeries);
  for (const s of series) {
    const k = key(s.entry_id, s.series_id);
    after.set(k, s);
    if (!known.has(s.entry_id)) problems.push(`${k}: no entry ${s.entry_id} in the code (src/eligibility/entries.ts)`);
    if (!noticeIds.has(s.notice_id)) problems.push(`${k}: no notice ${s.notice_id}, here or live`);
    const youngest = yearsBefore(s.age_on, s.age_min);
    if (s.born_to !== youngest) problems.push(`${k} born_to: ${s.born_to}, but ${s.age_min} years before ${s.age_on} is ${youngest}`);
    const oldest = yearsBefore(s.age_on, s.age_max);
    if (s.born_from !== oldest && s.born_from !== addDays(oldest, 1)) {
      problems.push(`${k} born_from: ${s.born_from}, but ${s.age_max} years before ${s.age_on} is ${oldest} (or the day after)`);
    }
    if (s.age_min >= s.age_max) problems.push(`${k}: age_min ${s.age_min} must be below age_max ${s.age_max}`);
    if (s.apply_from && s.apply_from >= s.apply_by) problems.push(`${k}: applications open ${s.apply_from}, after they close ${s.apply_by}`);
    if (s.apply_by >= s.starts || (s.exam && (s.apply_by >= s.exam || s.exam >= s.starts))) {
      problems.push(`${k}: apply by ${s.apply_by}, exam ${s.exam ?? '(none)'} and course ${s.starts} must come in that order`);
    }
    const was = liveSeries.get(k);
    if (!was) changes.push(`${k}: new`);
    else for (const f of SERIES_FIELDS) {
      const old = f === 'notice_id' ? was.notice.id : was[f];
      if (old !== s[f]) changes.push(`${k} ${f}: ${old} -> ${s[f]}`);
    }
  }

  const label = (s: Pick<FileSeries, 'label_template' | 'label_base' | 'label_step'>, n: number) => s.label_template.replace('{n}', String(s.label_base + s.label_step * n));
  const nextThree = (s: Pick<FileSeries, 'label_template' | 'label_base' | 'label_step'>) => [1, 2, 3].map((n) => label(s, n));

  const dropped = new Set(drop.map((d) => `${key(d.entry_id, d.series_id)} ${d.label}`));
  for (const d of drop) {
    const k = key(d.entry_id, d.series_id);
    const was = liveSeries.get(k)?.schedule.some((x) => x.label === d.label);
    changes.push(`${k} schedule ${d.label}: ${was ? 'dropped' : 'not there to drop'}`);
  }

  // Every calendar date that would remain: the live ones not dropped or replaced, and the file's.
  const setKeys = new Set(set.map((x) => `${key(x.entry_id, x.series_id)} ${x.label}`));
  const remaining = [
    ...live.flatMap((r) => r.schedule.map((x) => ({ k: key(r.entry_id, r.series_id), label: x.label, fromFile: false }))).filter((x) => !dropped.has(`${x.k} ${x.label}`) && !setKeys.has(`${x.k} ${x.label}`)),
    ...set.map((x) => ({ k: key(x.entry_id, x.series_id), label: x.label, fromFile: true })),
  ];
  for (const x of set) {
    if (!noticeIds.has(x.source_id)) problems.push(`${key(x.entry_id, x.series_id)} schedule ${x.label}: no notice ${x.source_id}, here or live`);
    if (x.apply_from && x.apply_from >= x.apply_by) problems.push(`${key(x.entry_id, x.series_id)} schedule ${x.label}: applications open after they close`);
    if (x.exam && x.apply_by >= x.exam) problems.push(`${key(x.entry_id, x.series_id)} schedule ${x.label}: the exam is before applications close`);
  }
  for (const x of remaining) {
    const s = after.get(x.k);
    if (!s) {
      problems.push(`${x.k} schedule ${x.label}: no such series, here or live`);
      continue;
    }
    const allowed = nextThree(s);
    if (!allowed.includes(x.label)) {
      problems.push(`${x.k} schedule ${x.label}: not one of the next three sittings (${allowed.join(', ')})${x.fromFile ? '' : '; drop it in schedule_drop'}`);
    }
  }
  for (const x of set) {
    const k = key(x.entry_id, x.series_id);
    const was = liveSeries.get(k)?.schedule.find((y) => y.label === x.label);
    if (!was) changes.push(`${k} schedule ${x.label}: new`);
    else for (const f of ['apply_from', 'apply_by', 'exam'] as const) if (was[f] !== x[f]) changes.push(`${k} schedule ${x.label} ${f}: ${was[f]} -> ${x[f]}`);
    if (was && was.source.id !== x.source_id) changes.push(`${k} schedule ${x.label} source: ${was.source.id} -> ${x.source_id}`);
  }

  return problems.length > 0 ? { ok: false, problems } : { ok: true, file, changes };
}
