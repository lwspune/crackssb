/**
 * Calendar dates as `YYYY-MM-DD` strings (D44). No Date objects and no time zones, so a boundary day cannot drift:
 * ISO strings compare correctly as strings, and arithmetic is done on the year, month and day themselves.
 */

export type IsoDate = string;

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

function daysIn(year: number, month: number): number {
  return month === 2 ? (year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28) : [4, 6, 9, 11].includes(month) ? 30 : 31;
}

function parts(date: IsoDate): [number, number, number] {
  const m = ISO.exec(date);
  if (!m) throw new Error(`not a date: ${date}`);
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

function iso(y: number, m: number, d: number): IsoDate {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** A real calendar date in `YYYY-MM-DD`. */
export function isIsoDate(value: string): boolean {
  const m = ISO.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  return mo >= 1 && mo <= 12 && d >= 1 && d <= daysIn(y, mo);
}

/** Whole months on (or back); a day past the end of the new month becomes its last day. */
export function addMonths(date: IsoDate, months: number): IsoDate {
  const [y, m, d] = parts(date);
  const index = y * 12 + (m - 1) + months;
  const ny = Math.floor(index / 12);
  const nm = (index % 12) + 1;
  return iso(ny, nm, Math.min(d, daysIn(ny, nm)));
}

export function addDays(date: IsoDate, days: number): IsoDate {
  let [y, m, d] = parts(date);
  d += days;
  while (d > daysIn(y, m)) {
    d -= daysIn(y, m);
    [y, m] = m === 12 ? [y + 1, 1] : [y, m + 1];
  }
  while (d < 1) {
    [y, m] = m === 1 ? [y - 1, 12] : [y, m - 1];
    d += daysIn(y, m);
  }
  return iso(y, m, d);
}

/** The same calendar day so many years earlier; half years allowed (16½ years before 1 Jul 2027 is 1 Jan 2011). */
export function yearsBefore(date: IsoDate, years: number): IsoDate {
  return addMonths(date, -Math.round(years * 12));
}

/** The school year a date falls in, named by the year it starts: it runs 1 April to 31 March. */
export function academicYear(date: IsoDate): number {
  const [y, m] = parts(date);
  return m >= 4 ? y : y - 1;
}

/** The college year a date falls in: it runs 1 July to 30 June. */
export function collegeYear(date: IsoDate): number {
  const [y, m] = parts(date);
  return m >= 7 ? y : y - 1;
}

/** "Jul 2027". */
export function monthYear(date: IsoDate): string {
  const [y, m] = parts(date);
  return `${MONTHS[m - 1]} ${y}`;
}

/** "2 Dec 2026". */
export function dayMonthYear(date: IsoDate): string {
  const [y, m, d] = parts(date);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}
