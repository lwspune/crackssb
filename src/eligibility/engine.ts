import { academicYear, addMonths, collegeYear } from './dates.ts';
import type { IsoDate } from './dates.ts';
import type { Entry, Notice, Series } from './entries.ts';

/**
 * Which entries a person can sit, and every sitting left (D44). Pure: `today` is passed in, nothing is sent
 * anywhere. Age is the notice's printed birth range, compared as dates; schooling is checked on the day
 * applications close, projected from where the person is today (school years turn on 1 April, college years on
 * 1 July). A sitting no notice has published yet is the last notice moved on whole years, and says so.
 */

export type Stage =
  | { readonly kind: 'school'; readonly cls: number }
  | { readonly kind: 'passed12' }
  | { readonly kind: 'college'; readonly year: number; readonly of: number }
  | { readonly kind: 'graduate' };

export interface Profile {
  readonly dob: IsoDate;
  readonly gender: 'male' | 'female';
  /** Not asked of a child under Class 11 aiming at no officer entry (D46): counts as unmarried. */
  readonly marital?: 'unmarried' | 'married' | 'widowed-divorced';
  readonly stage: Stage;
  /** Class 12 subjects, once chosen: Physics, Chemistry and Maths; Physics and Maths without Chemistry; other. */
  readonly stream?: 'pcm' | 'pm' | 'other';
  readonly degree?: 'engineering' | 'bsc-physics' | 'other';
}

export interface SittingResult {
  readonly label: string;
  readonly applyFrom?: IsoDate;
  readonly applyBy: IsoDate;
  readonly exam?: IsoDate;
  readonly starts: IsoDate;
  /** No notice has published this sitting yet; its dates are the last notice's, a year or more on. */
  readonly projected: boolean;
  readonly notice: Notice;
  /** The calendar its dates come from, when one has scheduled it before its notice (D49). The age range stays projected. */
  readonly datedBy?: Notice;
}

export interface EntryResult {
  readonly entry: Entry;
  /** Every sitting ahead this person can sit, in date order. */
  readonly sittings: readonly SittingResult[];
  /** The first sitting, when its applications are open today. */
  readonly open: SittingResult | null;
  /** Why there is no sitting, when there is none. */
  readonly reason: string | null;
  readonly notes: readonly string[];
}

/** How far ahead sittings are listed. */
export const HORIZON_YEARS = 15;

const PCM = 'Physics, Chemistry and Maths in Class 12';
const PM = 'Physics and Maths in Class 12';

/**
 * A sitting with its age rule: the birth range, and the ages the notice prints beside it, counted on `ageOn`.
 * `closed`: applications have closed, its exam (or, with none, its course) is still ahead.
 */
export type SittingAhead = SittingResult & { readonly born: readonly [IsoDate, IsoDate]; readonly ages: readonly [number, number]; readonly ageOn: IsoDate; readonly closed: boolean };

/**
 * Every sitting of a series whose applications close between today and `until` (the horizon unless given). With
 * `closed`, also those whose applications have closed while the exam, or the course where there is none, is ahead:
 * the age-limit pages keep a sitting people still search for (D49); the calculator lists only what can be applied for.
 */
export function sittingsAhead(series: Series, today: IsoDate, until: IsoDate = addMonths(today, HORIZON_YEARS * 12), opts: { readonly closed?: boolean } = {}): SittingAhead[] {
  const out: SittingAhead[] = [];
  const a = series.anchor;
  for (let k = 0; ; k++) {
    const move = (d: IsoDate) => addMonths(d, 12 * k);
    const label = series.label(k);
    const dated = series.schedule?.[label];
    const applyBy = dated?.applyBy ?? move(a.applyBy);
    if (applyBy > until) break;
    const applyFrom = dated ? dated.applyFrom : a.applyFrom && move(a.applyFrom);
    const exam = dated ? dated.exam : a.exam && move(a.exam);
    const closed = applyBy < today;
    if (closed && !(opts.closed && (exam ?? move(a.starts)) >= today)) continue;
    out.push({
      label,
      ...(applyFrom ? { applyFrom } : {}),
      applyBy,
      ...(exam ? { exam } : {}),
      starts: move(a.starts),
      projected: !(series.notified && k === 0),
      notice: series.notice,
      ...(dated ? { datedBy: dated.source } : {}),
      born: [move(a.born[0]), move(a.born[1])],
      ages: a.ages,
      ageOn: move(a.ageOn),
      closed,
    });
  }
  return out;
}

/** The class someone at school today will be in on `date`; past school, 13. */
function classOn(p: Profile, today: IsoDate, date: IsoDate): number {
  return p.stage.kind === 'school' ? p.stage.cls + academicYear(date) - academicYear(today) : 13;
}

/** In the final year of a degree, or past it, on `date`. Someone at school is assumed to start a three-year degree after Class 12. */
function degreeBy(p: Profile, today: IsoDate, date: IsoDate): boolean {
  switch (p.stage.kind) {
    case 'graduate':
      return true;
    case 'passed12':
      return false;
    case 'college':
      return collegeYear(date) >= collegeYear(today) + p.stage.of - p.stage.year;
    case 'school': {
      const class12Year = academicYear(today) + 12 - p.stage.cls;
      return collegeYear(date) >= class12Year + 3;
    }
  }
}

function educationMet(entry: Entry, p: Profile, today: IsoDate, date: IsoDate): boolean {
  const e = entry.education;
  switch (e.kind) {
    case 'class':
      return classOn(p, today, date) >= e.atLeast;
    case 'class12':
      return classOn(p, today, date) >= 12;
    case 'passed12':
      return classOn(p, today, date) >= 13;
    case 'degree':
      return degreeBy(p, today, date);
  }
}

/** The schooling an entry asks for, as one line. */
export function educationReason(entry: Entry): string {
  const e = entry.education;
  switch (e.kind) {
    case 'class':
      return `Needs Class ${e.atLeast} or above when applying.`;
    case 'class12':
      return 'Needs Class 12, or Class 12 passed, when applying.';
    case 'passed12':
      return 'Needs Class 12 passed when applying.';
    case 'degree':
      return 'Needs a degree, or its final year, when applying.';
  }
}

type Check = { fail: string } | { note: string } | null;

/** The notice's subjects against what the person has chosen; not chosen yet is a note, not a refusal. */
function subjects(entry: Entry, p: Pick<Profile, 'stream' | 'degree'>): Check {
  const stream = p.stream;
  const hasPM = stream === undefined ? undefined : stream === 'pcm' || stream === 'pm';
  switch (entry.subjects) {
    case undefined:
      return null;
    case 'wings':
      if (stream === 'pcm') return null;
      return stream === undefined
        ? { note: `The Air Force and Navy wings need ${PCM}.` }
        : { note: `Army wing only: the Air Force and Navy wings need ${PCM}.` };
    case 'pcm':
      if (stream === undefined) return { note: `Needs ${PCM}.` };
      return stream === 'pcm' ? null : { fail: `Needs ${PCM}.` };
    case 'pm':
      if (hasPM === undefined) return { note: `Needs ${PM}.` };
      return hasPM ? null : { fail: `Needs ${PM}.` };
    case 'afa':
      if (p.degree === 'engineering' || hasPM) return null;
      return hasPM === undefined ? { note: `Needs ${PM}, or an engineering degree.` } : { fail: `Needs ${PM}, or an engineering degree.` };
    case 'ina': {
      const text = `Needs a degree in engineering, or a B.Sc. with Physics, and ${PM}.`;
      const degreeOk = p.degree === undefined ? undefined : p.degree !== 'other';
      if (hasPM === false || degreeOk === false) return { fail: text };
      return hasPM && degreeOk ? null : { note: text };
    }
  }
}

/** The subjects an entry asks for, as one line, or null when it asks for none. */
export function subjectsRule(entry: Entry): string | null {
  const check = subjects(entry, {});
  return check && 'note' in check ? check.note : null;
}

function personal(entry: Entry, p: Profile): Check {
  const marital = p.marital ?? 'unmarried';
  if (entry.menOnly && p.gender === 'female') return { fail: 'Men only.' };
  if (entry.marital === 'unmarried' && marital !== 'unmarried') return { fail: 'Unmarried candidates only.' };
  if (entry.marital === 'ota') {
    if (p.gender === 'male' && marital !== 'unmarried') return { fail: 'Unmarried men only; widowed or divorced women may apply.' };
    if (p.gender === 'female' && marital === 'married') return { fail: 'Unmarried women, or issueless widows and divorcees, only.' };
    if (p.gender === 'female' && marital === 'widowed-divorced') return { note: 'Widows and divorcees: issueless, and not remarried.' };
  }
  return null;
}

/** A sitting as the page shows it: the birth range has done its work. */
function withoutRange(s: SittingAhead): SittingResult {
  const { label, applyFrom, applyBy, exam, starts, projected, notice, datedBy } = s;
  return { label, applyBy, starts, projected, notice, ...(applyFrom ? { applyFrom } : {}), ...(exam ? { exam } : {}), ...(datedBy ? { datedBy } : {}) };
}

function forEntry(entry: Entry, p: Profile, today: IsoDate): EntryResult {
  const notes: string[] = [...entry.notes];
  if (p.gender === 'female' && entry.girlsNote) notes.push(entry.girlsNote);
  const none = (reason: string): EntryResult => ({ entry, sittings: [], open: null, reason, notes });

  for (const check of [personal(entry, p), subjects(entry, p)]) {
    if (check && 'fail' in check) return none(check.fail);
    if (check && 'note' in check) notes.push(check.note);
  }

  const all = entry.series.flatMap((s) => sittingsAhead(s, today)).sort((a, b) => (a.applyBy < b.applyBy ? -1 : a.applyBy > b.applyBy ? 1 : 0));
  const byAge = all.filter((s) => p.dob >= s.born[0] && p.dob <= s.born[1]);
  const sittings: SittingResult[] = byAge.filter((s) => educationMet(entry, p, today, s.applyBy)).map(withoutRange);

  if (sittings.length === 0) {
    if (byAge.length > 0) return none(educationReason(entry));
    const oldest = all.length > 0 && all.every((s) => p.dob < s.born[0]);
    return none(oldest || all.length === 0 ? 'Over the age limit for every sitting ahead.' : `Under the age limit for every sitting in the next ${HORIZON_YEARS} years.`);
  }

  if (entry.education.kind === 'degree' && p.stage.kind === 'school') notes.push('Assumes a three-year degree straight after Class 12.');
  const first = sittings[0];
  const open = !first.projected && first.applyFrom !== undefined && first.applyFrom <= today && today <= first.applyBy ? first : null;
  return { entry, sittings, open, reason: null, notes };
}

/** Every entry, in the order given (the database's sittings joined to the code's rules: series.ts). */
export function checkEligibility(p: Profile, today: IsoDate, entries: readonly Entry[]): EntryResult[] {
  return entries.map((entry) => forEntry(entry, p, today));
}
