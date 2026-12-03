import type { IsoDate } from './dates.ts';
import { ENTRY_RULES } from './entries.ts';
import type { Entry, EntryRules, Scheduled, Series } from './entries.ts';

/**
 * The sittings as the database holds them (0026, D50): each notice, each series' anchor and the dates a calendar gives
 * before a notice, joined to the rules the code keeps (entries.ts). Rows are checked at the boundary first
 * (series-parse.ts, server-side, so the calculator ships no validator). Relative imports only: the notices script
 * loads it under plain Node.
 */

export interface NoticeRow {
  readonly id: string;
  readonly title: string;
  readonly dated: IsoDate;
  readonly url: string;
}

export interface ScheduleRow {
  readonly label: string;
  readonly apply_from: IsoDate | null;
  readonly apply_by: IsoDate;
  readonly exam: IsoDate | null;
  readonly source: NoticeRow;
}

export interface SeriesRow {
  readonly entry_id: string;
  readonly series_id: string;
  readonly notified: boolean;
  readonly label_template: string;
  readonly label_base: number;
  readonly label_step: number;
  readonly apply_from: IsoDate | null;
  readonly apply_by: IsoDate;
  readonly exam: IsoDate | null;
  readonly starts: IsoDate;
  readonly age_on: IsoDate;
  readonly age_min: number;
  readonly age_max: number;
  readonly born_from: IsoDate;
  readonly born_to: IsoDate;
  readonly read_on: IsoDate;
  readonly notice: NoticeRow;
  readonly schedule: readonly ScheduleRow[];
}

/** What PostgREST is asked for: each series with its notice and its calendar dates (the loader and the script share it). */
export const SERIES_SELECT =
  'entry_id, series_id, notified, label_template, label_base, label_step, apply_from, apply_by, exam, starts, age_on, age_min, age_max, born_from, born_to, read_on, ' +
  'notice:exam_notices!exam_series_notice_id_fkey(id, title, dated, url), ' +
  'schedule:exam_schedule(label, apply_from, apply_by, exam, source:exam_notices!exam_schedule_source_id_fkey(id, title, dated, url))';

const notice = (n: SeriesRow['notice']) => ({ title: n.title, dated: n.dated, url: n.url });

function toSeries(r: SeriesRow): Series {
  const schedule: Record<string, Scheduled> = {};
  for (const x of r.schedule) {
    schedule[x.label] = { source: notice(x.source), applyBy: x.apply_by, ...(x.apply_from ? { applyFrom: x.apply_from } : {}), ...(x.exam ? { exam: x.exam } : {}) };
  }
  return {
    id: r.series_id,
    notice: notice(r.notice),
    notified: r.notified,
    label: (k) => r.label_template.replace('{n}', String(r.label_base + r.label_step * k)),
    readOn: r.read_on,
    anchor: {
      ...(r.apply_from ? { applyFrom: r.apply_from } : {}),
      applyBy: r.apply_by,
      ...(r.exam ? { exam: r.exam } : {}),
      starts: r.starts,
      ageOn: r.age_on,
      ages: [r.age_min, r.age_max],
      born: [r.born_from, r.born_to],
    },
    ...(r.schedule.length > 0 ? { schedule } : {}),
  };
}

/** Every entry the code knows, with its series from the rows, in the code's order; each series in id order. */
export function buildEntries(rows: readonly SeriesRow[], rules: readonly EntryRules[] = ENTRY_RULES): Entry[] {
  const known = new Set(rules.map((e) => e.id));
  const stray = rows.find((r) => !known.has(r.entry_id));
  if (stray) throw new Error(`exam series: no entry ${stray.entry_id} in the code`);
  return rules.map((rule) => {
    const series = rows
      .filter((r) => r.entry_id === rule.id)
      .sort((a, b) => (a.series_id < b.series_id ? -1 : 1))
      .map(toSeries);
    if (series.length === 0) throw new Error(`exam series: ${rule.id} has no sitting`);
    return { ...rule, series };
  });
}

/** The latest day any of the rules were read from a notice: what the pages say they are "as of". */
export function rulesReadOn(entries: readonly Entry[]): IsoDate {
  return entries.flatMap((e) => e.series.map((s) => s.readOn)).reduce((a, b) => (a > b ? a : b));
}
