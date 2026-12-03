import type { IsoDate } from './dates.ts';

/**
 * The entries the eligibility calculator knows (D44). A series is one recurring sitting (NDA (I) every
 * December–April, NDA (II) every May–September); its anchor is the last sitting a notice was published for, copied
 * as printed. Later sittings are the anchor moved on whole years (engine.ts), which keeps each notice's own
 * convention at the boundary day: the notices differ on it (CDS (I) 2027 starts its ranges on the 1st, the 2026
 * notice on the 2nd).
 *
 * The sittings live in the database (0026, D50): a new notice goes live with `npm run notices:set`, no deploy
 * (series.ts joins them to these rules). What stays here does not change with a notice: who may apply and what
 * schooling, subjects and status each entry asks for.
 */

export interface Notice {
  readonly title: string;
  readonly dated: IsoDate;
  readonly url: string;
}

export interface Sitting {
  readonly applyFrom?: IsoDate;
  /** Applications close; education is checked on this day. */
  readonly applyBy: IsoDate;
  /** The written exam. TES has none: it shortlists on Class 12 and JEE Main marks. */
  readonly exam?: IsoDate;
  /** The course or school year begins. */
  readonly starts: IsoDate;
  /** The day the ages are counted on, and the ages printed beside the range. */
  readonly ageOn: IsoDate;
  readonly ages: readonly [number, number];
  /** Born on or after the first date and on or before the second, as the notice prints them. */
  readonly born: readonly [IsoDate, IsoDate];
}

/** A later sitting's dates as an official calendar schedules them, before its notice: never its age range (D49). */
export interface Scheduled {
  readonly source: Notice;
  readonly applyFrom?: IsoDate;
  readonly applyBy: IsoDate;
  readonly exam?: IsoDate;
}

export interface Series {
  readonly id: string;
  readonly notice: Notice;
  readonly anchor: Sitting;
  /** False when no notice has published this sitting yet: its dates follow the rule the notice states. */
  readonly notified: boolean;
  /** The sitting's name, `k` years after the anchor. */
  readonly label: (k: number) => string;
  /** Later sittings, by label, whose dates a calendar has published. Drop one when its notice becomes the anchor. */
  readonly schedule?: Readonly<Record<string, Scheduled>>;
  /** The day these dates were read from the notice. */
  readonly readOn: IsoDate;
}

/** What schooling the notice asks for by the time applications close. */
export type Education =
  | { readonly kind: 'class'; readonly atLeast: number }
  | { readonly kind: 'class12' }
  | { readonly kind: 'passed12' }
  | { readonly kind: 'degree' };

/**
 * Subjects the notice asks for. `pcm`: Physics, Chemistry and Maths in Class 12. `pm`: Physics and Maths in
 * Class 12. `ina`: a degree in engineering or a B.Sc. with Physics, and Physics and Maths in Class 12.
 * `afa`: Physics and Maths in Class 12, or an engineering degree. `wings`: NDA's Army wing takes any Class 12;
 * its Air Force and Navy wings want Physics, Chemistry and Maths.
 */
export type Subjects = 'pcm' | 'pm' | 'ina' | 'afa' | 'wings';

export interface Entry {
  readonly id: string;
  readonly name: string;
  readonly group: 'school' | 'officer';
  readonly summary: string;
  readonly series: readonly Series[];
  readonly education: Education;
  readonly menOnly?: true;
  /** `unmarried`: unmarried only. `ota`: unmarried men; unmarried women, or issueless widows and divorcees. */
  readonly marital?: 'unmarried' | 'ota';
  readonly subjects?: Subjects;
  /** What the calculator cannot check, shown with every result. */
  readonly notes: readonly string[];
  readonly girlsNote?: string;
  readonly pyqVault?: { readonly path: string; readonly label: string };
  /** Selection goes through the SSB. */
  readonly ssb: boolean;
}

/** What the code keeps of an entry: everything but its sittings, which live in the database (0026, D50). */
export type EntryRules = Omit<Entry, 'series'>;

export const PYQ_VAULT = 'https://www.pyqvault.com';

const RMS_NOTE = 'Six months more on the upper age for wards of personnel killed in action.';

export const ENTRY_RULES: readonly EntryRules[] = [
  {
    id: 'aissee-6', name: 'Sainik School, Class 6', group: 'school', summary: 'AISSEE, run by NTA, for Sainik Schools and approved new Sainik Schools.',
    education: { kind: 'class', atLeast: 5 },
    notes: ['Most seats are kept for children of the home state.'],
    girlsNote: 'Seats for girls are limited: check each school in the bulletin.',
    pyqVault: { path: '/mock/exam/aissee-6', label: 'AISSEE Class 6 mocks' },
    ssb: false,
  },
  {
    id: 'aissee-9', name: 'Sainik School, Class 9', group: 'school', summary: 'AISSEE, run by NTA. Class 8 passed by admission.',
    education: { kind: 'class', atLeast: 8 },
    notes: ['Most seats are kept for children of the home state.'],
    girlsNote: 'Seats for girls in Class 9 depend on vacancies.',
    pyqVault: { path: '/mock/exam/aissee-9', label: 'AISSEE Class 9 mocks' },
    ssb: false,
  },
  {
    id: 'rms-6', name: 'Rashtriya Military School, Class 6', group: 'school', summary: 'RMS CET, run by NTA, for the five Rashtriya Military Schools.',
    education: { kind: 'class', atLeast: 5 },
    notes: [RMS_NOTE],
    girlsNote: 'Seats for girls: 10%, at most 30 across the five schools.',
    pyqVault: { path: '/exams/rms-cet-6', label: 'RMS CET Class 6 papers' },
    ssb: false,
  },
  {
    id: 'rms-9', name: 'Rashtriya Military School, Class 9', group: 'school', summary: 'RMS CET, run by NTA. Class 8 passed by admission.',
    education: { kind: 'class', atLeast: 8 },
    notes: [RMS_NOTE],
    girlsNote: 'Seats for girls: 10% of the total.',
    pyqVault: { path: '/mock/exam/rms-cet-9', label: 'RMS CET Class 9 mocks' },
    ssb: false,
  },
  {
    id: 'rimc', name: 'RIMC Dehradun, Class 8', group: 'school', summary: 'Two terms a year: a December exam for July, a June exam for January.',
    education: { kind: 'class', atLeast: 7 },
    notes: ['Seats are given state by state, by merit.'],
    girlsNote: 'Seats for girls: about 10 a term, against 25 for boys.',
    pyqVault: { path: '/exams/rimc', label: 'RIMC papers' },
    ssb: false,
  },
  {
    id: 'nda', name: 'NDA', group: 'officer', summary: 'National Defence Academy: Army, Navy and Air Force, straight after Class 12.',
    education: { kind: 'class12' },
    marital: 'unmarried',
    subjects: 'wings',
    notes: [],
    pyqVault: { path: '/mock/exam/nda', label: 'NDA mocks' },
    ssb: true,
  },
  {
    id: 'tes', name: 'Army TES', group: 'officer', summary: '10+2 Technical Entry: no written exam, shortlisted on Class 12 and JEE Main.',
    education: { kind: 'passed12' },
    menOnly: true,
    marital: 'unmarried',
    subjects: 'pcm',
    notes: ['60% aggregate in Physics, Chemistry and Maths.', 'JEE Main taken in the year you apply.'],
    pyqVault: { path: '/mock/exam/jee-mains', label: 'JEE Main mocks' },
    ssb: true,
  },
  {
    id: 'cds-ima', name: 'CDS: IMA', group: 'officer', summary: 'Indian Military Academy, Dehradun: a permanent commission in the Army.',
    education: { kind: 'degree' },
    menOnly: true,
    marital: 'unmarried',
    notes: [],
    pyqVault: { path: '/mock/exam/cds', label: 'CDS mocks' },
    ssb: true,
  },
  {
    id: 'cds-ina', name: 'CDS: INA', group: 'officer', summary: 'Indian Naval Academy, Ezhimala: the Navy’s executive branch.',
    education: { kind: 'degree' },
    menOnly: true,
    marital: 'unmarried',
    subjects: 'ina',
    notes: [],
    pyqVault: { path: '/mock/exam/cds', label: 'CDS mocks' },
    ssb: true,
  },
  {
    id: 'cds-afa', name: 'CDS: AFA', group: 'officer', summary: 'Air Force Academy, Hyderabad: the flying branch.',
    education: { kind: 'degree' },
    menOnly: true,
    marital: 'unmarried',
    subjects: 'afa',
    notes: ['A commercial pilot licence raises the upper age to 26.'],
    pyqVault: { path: '/mock/exam/cds', label: 'CDS mocks' },
    ssb: true,
  },
  {
    id: 'cds-ota', name: 'CDS: OTA', group: 'officer', summary: 'Officers Training Academy, Chennai: a short service commission in the Army. Men and women.',
    education: { kind: 'degree' },
    marital: 'ota',
    notes: [],
    pyqVault: { path: '/mock/exam/cds', label: 'CDS mocks' },
    ssb: true,
  },
  {
    id: 'afcat-flying', name: 'AFCAT: Flying', group: 'officer', summary: 'Indian Air Force, flying branch. Men and women.',
    education: { kind: 'degree' },
    marital: 'unmarried',
    subjects: 'pm',
    notes: ['A commercial pilot licence raises the upper age to 26.'],
    pyqVault: { path: '/exams/afcat', label: 'AFCAT practice' },
    ssb: true,
  },
  {
    id: 'afcat-ground', name: 'AFCAT: Ground Duty', group: 'officer', summary: 'Indian Air Force, technical and non-technical branches. Men and women.',
    education: { kind: 'degree' },
    marital: 'unmarried',
    notes: ['Each branch lists the degrees it takes; technical branches need engineering.'],
    pyqVault: { path: '/exams/afcat', label: 'AFCAT practice' },
    ssb: true,
  },
];
