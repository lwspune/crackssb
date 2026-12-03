import type { IsoDate } from './dates.ts';

/**
 * The entries the eligibility calculator knows (D44), each from its latest official notice. A series is one
 * recurring sitting (NDA (I) every December–April, NDA (II) every May–September); its anchor is the last
 * sitting a notice was published for, copied as printed. Later sittings are the anchor moved on whole years
 * (engine.ts), which keeps each notice's own convention at the boundary day: the notices differ on it, even
 * between the two sittings of one exam (NDA (I) 2026 starts its range on the 1st, CDS (I) 2026 on the 2nd).
 *
 * Read from the notices on 2026-11-30; NDA (I) and CDS (I) 2027 on 2026-12-03. When a new notice comes out, move the anchor to it.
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

export const PYQ_VAULT = 'https://www.pyqvault.com';

const NTA_CDN = 'https://cdnbbsr.s3waas.gov.in/s388a839f2f6f1427879fc33ee4acf4f66/uploads';

/** Every notice an entry cites, by key. Guides cite these too, so a notice that moves is fixed in one place. */
export const NOTICES = {
  aissee: { title: 'NTA, AISSEE-2027 Information Bulletin', dated: '2026-11-03', url: `${NTA_CDN}/2026/11/202611031403322790.pdf` },
  rms: { title: 'NTA, RMS CET-2026 Information Bulletin', dated: '2026-09-23', url: `${NTA_CDN}/2026/10/20261015369621797.pdf` },
  rimc: { title: 'NTA, RIMCEE-2026 Information Bulletin', dated: '2026-09-01', url: `${NTA_CDN}/2026/09/202609011042052466.pdf` },
  nda1: { title: 'UPSC Examination Notice 3/2027-NDA-I', dated: '2026-12-02', url: 'https://www.upsc.gov.in/uploads/2026/09/Notif-NDANA-I-27-Engl-02122027.pdf' },
  nda2: { title: 'UPSC Examination Notice 10/2026-NDA-II', dated: '2026-05-20', url: 'https://www.upsc.gov.in/uploads/2026/06/Notif-NDA-II-2026-Engl-200526.pdf' },
  cds1: { title: 'UPSC Examination Notice 4/2027-CDS-I', dated: '2026-12-02', url: 'https://www.upsc.gov.in/uploads/2026/09/Notif-CDSE-I-27-Engl-02122027.pdf' },
  cds2: { title: 'UPSC Examination Notice 11/2026-CDS-II', dated: '2026-05-20', url: 'https://www.upsc.gov.in/uploads/2026/06/Notif-CDS-II-2026-Engl-200526-1.pdf' },
  afcat1: { title: 'Indian Air Force, AFCAT 01/2027 notification', dated: '2026-11-12', url: 'https://careerairforce.gov.in/sites/default/files/2026-11/Notification-for-AFCAT-2027.pdf' },
  afcat2: { title: 'Indian Air Force, AFCAT 02/2026 notification', dated: '2026-05-20', url: 'https://afcat.edcil.co.in/assets/images/news/AFCAT_02_2026/Notification%20for%20AFCAT%20Cycle%2002-2026.pdf' },
  tes52: { title: 'Indian Army, 10+2 TES-52 notification', dated: '2024-05-13', url: 'https://joinindianarmy.nic.in/' },
  upsc2027: { title: 'UPSC Annual Calendar 2027', dated: '2026-05-20', url: 'https://www.upsc.gov.in/uploads/2026/06/Calendar-Year-2027-Engl-200526.pdf' },
  tes57: { title: 'Indian Army, 10+2 TES-57 notification', dated: '2026-10-14', url: 'https://joinindianarmy.nic.in/writereaddata/Portal/NotificationPDF/NOTIFICATION_OF_TES-57.pdf' },
} as const satisfies Record<string, Notice>;
const N = NOTICES;

const year = (base: number) => (k: number) => base + k;

/** UPSC's calendar for 2027 (as on 20 May 2026): NDA (II) and CDS (II) 2027 notified 12 May, closing 1 Jun, exam 19 Sep. */
const UPSC_II_2027: Scheduled = { source: N.upsc2027, applyFrom: '2027-05-12', applyBy: '2027-06-01', exam: '2027-09-19' };
const ndaYear = year(2026);
const aisseeYear = year(2027);

/** UPSC's two sittings of CDS, (I) 2027 and (II) 2026, with each academy's course and range. */
function cds(course: { starts1: IsoDate; starts2: IsoDate; ageOn1?: IsoDate; ageOn2?: IsoDate; ages: [number, number]; born1: [IsoDate, IsoDate]; born2: [IsoDate, IsoDate] }): Series[] {
  return [
    {
      id: 'cds-1', notice: N.cds1, notified: true, label: (k) => `CDS (I) ${aisseeYear(k)}`,
      anchor: { applyFrom: '2026-12-02', applyBy: '2026-12-22', exam: '2027-04-11', starts: course.starts1, ageOn: course.ageOn1 ?? course.starts1, ages: course.ages, born: course.born1 },
    },
    {
      id: 'cds-2', notice: N.cds2, notified: true, label: (k) => `CDS (II) ${ndaYear(k)}`, schedule: { 'CDS (II) 2027': UPSC_II_2027 },
      anchor: { applyFrom: '2026-05-20', applyBy: '2026-06-11', exam: '2026-09-13', starts: course.starts2, ageOn: course.ageOn2 ?? course.starts2, ages: course.ages, born: course.born2 },
    },
  ];
}

/** The IAF's two AFCAT cycles: 01/2027 (read 2026-11-30, its notice prints no date: `dated` is applications opening) and 02/2026. */
function afcat(ages: [number, number], born1: [IsoDate, IsoDate], born2: [IsoDate, IsoDate]): Series[] {
  return [
    {
      id: 'afcat-1', notice: N.afcat1, notified: true, label: (k) => `AFCAT 01/${aisseeYear(k)}`,
      anchor: { applyFrom: '2026-11-12', applyBy: '2026-12-11', exam: '2027-01-31', starts: '2028-01-01', ageOn: '2028-01-01', ages, born: born1 },
    },
    {
      id: 'afcat-2', notice: N.afcat2, notified: true, label: (k) => `AFCAT 02/${ndaYear(k)}`,
      anchor: { applyFrom: '2026-05-20', applyBy: '2026-06-19', exam: '2026-08-08', starts: '2027-07-01', ageOn: '2027-07-01', ages, born: born2 },
    },
  ];
}

const aissee = (ages: [number, number], born: [IsoDate, IsoDate]): Series[] => [
  {
    id: 'aissee', notice: N.aissee, notified: true, label: (k) => `AISSEE ${aisseeYear(k)}`,
    anchor: { applyFrom: '2026-11-03', applyBy: '2026-12-02', exam: '2027-01-25', starts: '2027-04-01', ageOn: '2027-03-31', ages, born },
  },
];

const rms = (ages: [number, number], born: [IsoDate, IsoDate]): Series[] => [
  {
    id: 'rms', notice: N.rms, notified: true, label: (k) => `RMS CET ${ndaYear(k)}`,
    anchor: { applyFrom: '2026-09-23', applyBy: '2026-10-20', exam: '2026-12-13', starts: '2027-04-01', ageOn: '2027-03-31', ages, born },
  },
];

const RMS_NOTE = 'Six months more on the upper age for wards of personnel killed in action.';

export const ENTRIES: readonly Entry[] = [
  {
    id: 'aissee-6', name: 'Sainik School, Class 6', group: 'school', summary: 'AISSEE, run by NTA, for Sainik Schools and approved new Sainik Schools.',
    series: aissee([10, 12], ['2015-04-01', '2017-03-31']),
    education: { kind: 'class', atLeast: 5 },
    notes: ['Most seats are kept for children of the home state.'],
    girlsNote: 'Seats for girls are limited: check each school in the bulletin.',
    pyqVault: { path: '/mock/exam/aissee-6', label: 'AISSEE Class 6 mocks' },
    ssb: false,
  },
  {
    id: 'aissee-9', name: 'Sainik School, Class 9', group: 'school', summary: 'AISSEE, run by NTA. Class 8 passed by admission.',
    series: aissee([13, 15], ['2012-04-01', '2014-03-31']),
    education: { kind: 'class', atLeast: 8 },
    notes: ['Most seats are kept for children of the home state.'],
    girlsNote: 'Seats for girls in Class 9 depend on vacancies.',
    pyqVault: { path: '/mock/exam/aissee-9', label: 'AISSEE Class 9 mocks' },
    ssb: false,
  },
  {
    id: 'rms-6', name: 'Rashtriya Military School, Class 6', group: 'school', summary: 'RMS CET, run by NTA, for the five Rashtriya Military Schools.',
    series: rms([10, 13], ['2014-04-01', '2017-03-31']),
    education: { kind: 'class', atLeast: 5 },
    notes: [RMS_NOTE],
    girlsNote: 'Seats for girls: 10%, at most 30 across the five schools.',
    pyqVault: { path: '/exams/rms-cet-6', label: 'RMS CET Class 6 papers' },
    ssb: false,
  },
  {
    id: 'rms-9', name: 'Rashtriya Military School, Class 9', group: 'school', summary: 'RMS CET, run by NTA. Class 8 passed by admission.',
    series: rms([13, 16], ['2011-04-01', '2014-03-31']),
    education: { kind: 'class', atLeast: 8 },
    notes: [RMS_NOTE],
    girlsNote: 'Seats for girls: 10% of the total.',
    pyqVault: { path: '/mock/exam/rms-cet-9', label: 'RMS CET Class 9 mocks' },
    ssb: false,
  },
  {
    id: 'rimc', name: 'RIMC Dehradun, Class 8', group: 'school', summary: 'Two terms a year: a December exam for July, a June exam for January.',
    series: [
      {
        id: 'rimc-dec', notice: N.rimc, notified: true, label: (k) => `RIMC entrance, Dec ${ndaYear(k)}`,
        anchor: { applyFrom: '2026-09-01', applyBy: '2026-09-30', exam: '2026-12-06', starts: '2027-07-17', ageOn: '2027-07-01', ages: [12.5, 14], born: ['2013-07-02', '2015-01-01'] },
      },
      {
        // The same bulletin states the January-term rule (para 4.1 (iv)): 12½ to 14 on 1 January, exam the June before.
        id: 'rimc-jun', notice: N.rimc, notified: false, label: (k) => `RIMC entrance, Jun ${aisseeYear(k)}`,
        anchor: { applyBy: '2027-03-31', exam: '2027-06-06', starts: '2028-01-17', ageOn: '2028-01-01', ages: [12.5, 14], born: ['2014-01-02', '2015-07-01'] },
      },
    ],
    education: { kind: 'class', atLeast: 7 },
    notes: ['Seats are given state by state, by merit.'],
    girlsNote: 'Seats for girls: about 10 a term, against 25 for boys.',
    pyqVault: { path: '/exams/rimc', label: 'RIMC papers' },
    ssb: false,
  },
  {
    id: 'nda', name: 'NDA', group: 'officer', summary: 'National Defence Academy: Army, Navy and Air Force, straight after Class 12.',
    series: [
      {
        id: 'nda-1', notice: N.nda1, notified: true, label: (k) => `NDA (I) ${aisseeYear(k)}`,
        anchor: { applyFrom: '2026-12-02', applyBy: '2026-12-22', exam: '2027-04-11', starts: '2028-01-01', ageOn: '2028-01-01', ages: [16.5, 19.5], born: ['2008-07-01', '2011-07-01'] },
      },
      {
        id: 'nda-2', notice: N.nda2, notified: true, label: (k) => `NDA (II) ${ndaYear(k)}`, schedule: { 'NDA (II) 2027': UPSC_II_2027 },
        anchor: { applyFrom: '2026-05-20', applyBy: '2026-06-11', exam: '2026-09-13', starts: '2027-07-01', ageOn: '2027-07-01', ages: [16.5, 19.5], born: ['2008-01-01', '2011-01-01'] },
      },
    ],
    education: { kind: 'class12' },
    marital: 'unmarried',
    subjects: 'wings',
    notes: [],
    pyqVault: { path: '/mock/exam/nda', label: 'NDA mocks' },
    ssb: true,
  },
  {
    id: 'tes', name: 'Army TES', group: 'officer', summary: '10+2 Technical Entry: no written exam, shortlisted on Class 12 and JEE Main.',
    series: [
      {
        id: 'tes-jan', notice: N.tes52, notified: true, label: (k) => `TES-${52 + 2 * k}`,
        anchor: { applyFrom: '2024-05-13', applyBy: '2024-06-13', starts: '2025-01-01', ageOn: '2025-01-01', ages: [16.5, 19.5], born: ['2005-07-02', '2008-07-01'] },
      },
      {
        id: 'tes-jul', notice: N.tes57, notified: true, label: (k) => `TES-${57 + 2 * k}`,
        anchor: { applyFrom: '2026-10-14', applyBy: '2026-11-12', starts: '2027-07-01', ageOn: '2027-07-01', ages: [16.5, 19.5], born: ['2008-01-01', '2011-01-01'] },
      },
    ],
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
    series: cds({ starts1: '2028-01-01', starts2: '2027-07-01', ages: [19, 24], born1: ['2004-01-01', '2009-01-01'], born2: ['2003-07-01', '2008-07-01'] }),
    education: { kind: 'degree' },
    menOnly: true,
    marital: 'unmarried',
    notes: [],
    pyqVault: { path: '/mock/exam/cds', label: 'CDS mocks' },
    ssb: true,
  },
  {
    id: 'cds-ina', name: 'CDS: INA', group: 'officer', summary: 'Indian Naval Academy, Ezhimala: the Navy’s executive branch.',
    series: cds({ starts1: '2028-01-01', starts2: '2027-07-01', ages: [19, 24], born1: ['2004-01-01', '2009-01-01'], born2: ['2003-07-01', '2008-07-01'] }),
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
    series: cds({ starts1: '2028-01-01', starts2: '2027-07-01', ages: [20, 24], born1: ['2004-01-01', '2008-01-01'], born2: ['2003-07-01', '2007-07-01'] }),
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
    series: cds({
      starts1: '2028-04-01', ageOn1: '2028-01-01', starts2: '2027-10-01', ageOn2: '2027-07-01', ages: [19, 25],
      born1: ['2003-01-01', '2009-01-01'], born2: ['2002-07-01', '2008-07-01'],
    }),
    education: { kind: 'degree' },
    marital: 'ota',
    notes: [],
    pyqVault: { path: '/mock/exam/cds', label: 'CDS mocks' },
    ssb: true,
  },
  {
    id: 'afcat-flying', name: 'AFCAT: Flying', group: 'officer', summary: 'Indian Air Force, flying branch. Men and women.',
    series: afcat([20, 24], ['2004-01-02', '2008-01-01'], ['2003-07-02', '2007-07-01']),
    education: { kind: 'degree' },
    marital: 'unmarried',
    subjects: 'pm',
    notes: ['A commercial pilot licence raises the upper age to 26.'],
    pyqVault: { path: '/exams/afcat', label: 'AFCAT practice' },
    ssb: true,
  },
  {
    id: 'afcat-ground', name: 'AFCAT: Ground Duty', group: 'officer', summary: 'Indian Air Force, technical and non-technical branches. Men and women.',
    series: afcat([20, 26], ['2002-01-02', '2008-01-01'], ['2001-07-02', '2007-07-01']),
    education: { kind: 'degree' },
    marital: 'unmarried',
    notes: ['Each branch lists the degrees it takes; technical branches need engineering.'],
    pyqVault: { path: '/exams/afcat', label: 'AFCAT practice' },
    ssb: true,
  },
];
