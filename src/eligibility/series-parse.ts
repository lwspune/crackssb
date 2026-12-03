import { z } from 'zod';
import { isIsoDate } from './dates.ts';
import type { SeriesRow } from './series.ts';

/** The rows from the database (or the frozen test fixture) checked at the boundary: server, script and tests only. */

const date = z.string().refine(isIsoDate, 'not a calendar date (YYYY-MM-DD)');

const NoticeRow = z.object({ id: z.string(), title: z.string().min(6), dated: date, url: z.url() });

const ScheduleRow = z.object({ label: z.string().min(1), apply_from: date.nullable(), apply_by: date, exam: date.nullable(), source: NoticeRow });

const SeriesRowSchema = z.object({
  entry_id: z.string().min(2),
  series_id: z.string().min(2),
  notified: z.boolean(),
  label_template: z.string().includes('{n}'),
  label_base: z.number().int().positive(),
  label_step: z.number().int().positive(),
  apply_from: date.nullable(),
  apply_by: date,
  exam: date.nullable(),
  starts: date,
  age_on: date,
  age_min: z.number().positive(),
  age_max: z.number().positive(),
  born_from: date,
  born_to: date,
  read_on: date,
  notice: NoticeRow,
  schedule: z.array(ScheduleRow),
});

/** The rows, or an error naming the row and the field. */
export function parseSeries(raw: unknown): SeriesRow[] {
  const parsed = z.array(SeriesRowSchema).safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new Error(`exam series: ${issue.path.join('.')}: ${issue.message}`);
  }
  return parsed.data satisfies SeriesRow[];
}
