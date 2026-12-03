import { SITE_URL } from '@/lib/site.ts';
import { addMonths, dayMonthYear, monthYear } from './dates.ts';
import type { IsoDate } from './dates.ts';
import { educationReason, sittingsAhead, subjectsRule } from './engine.ts';
import type { SittingAhead } from './engine.ts';
import { PYQ_VAULT } from './entries.ts';
import type { Entry, Notice } from './entries.ts';
import { rulesReadOn } from './series.ts';

/**
 * The age-limit pages: one per exam people search for ("NDA age limit"), each answering in its first line. Every
 * date is the engine's, from the notices in entries.ts, so a page cannot disagree with the attempts calculator, and
 * moving a series to its new notice updates its page. Sittings shown (D49): a closed one while its exam is ahead,
 * those whose applications close in the next twelve months, and each series' next one after; the calculator gives a
 * person all of theirs.
 */

export interface AgeLimitExam {
  readonly slug: string;
  /** As people search for it. */
  readonly exam: string;
  /** Officer entries say women; school entries say girls. */
  readonly who: 'women' | 'girls';
  /** Each entry on the page, with the short name the answer uses. */
  readonly entries: readonly { readonly id: string; readonly short: string }[];
}

export const AGE_LIMIT_EXAMS: readonly AgeLimitExam[] = [
  { slug: 'nda', exam: 'NDA', who: 'women', entries: [{ id: 'nda', short: 'NDA' }] },
  { slug: 'cds', exam: 'CDS', who: 'women', entries: [{ id: 'cds-ima', short: 'IMA' }, { id: 'cds-ina', short: 'INA' }, { id: 'cds-afa', short: 'AFA' }, { id: 'cds-ota', short: 'OTA' }] },
  { slug: 'afcat', exam: 'AFCAT', who: 'women', entries: [{ id: 'afcat-flying', short: 'Flying' }, { id: 'afcat-ground', short: 'Ground Duty' }] },
  { slug: 'army-tes', exam: 'Army TES', who: 'women', entries: [{ id: 'tes', short: 'TES' }] },
  { slug: 'sainik-school', exam: 'Sainik School', who: 'girls', entries: [{ id: 'aissee-6', short: 'Class 6' }, { id: 'aissee-9', short: 'Class 9' }] },
  { slug: 'rms', exam: 'RMS', who: 'girls', entries: [{ id: 'rms-6', short: 'Class 6' }, { id: 'rms-9', short: 'Class 9' }] },
  { slug: 'rimc', exam: 'RIMC', who: 'girls', entries: [{ id: 'rimc', short: 'RIMC' }] },
];

export const AGE_LIMIT_HUB = {
  path: '/age-limit',
  title: 'Age Limits for NDA, CDS, AFCAT and Military Schools',
  heading: 'Age limits, exam by exam',
  description: 'Age limits for NDA, CDS, AFCAT, Army TES, Sainik Schools, RMS and RIMC: the birth dates each official notice allows, to the day.',
} as const;

export const agePath = (slug: string) => `${AGE_LIMIT_HUB.path}/${slug}`;

const CLOSE_WITHIN_MONTHS = 12;

/** 16.5 → "16½". */
const age = (n: number) => (Number.isInteger(n) ? String(n) : `${Math.floor(n)}½`);
export const agesText = ([a, b]: readonly [number, number]) => `${age(a)} to ${age(b)}`;
const d = dayMonthYear;

/** "A", "A and B", "A, B and C". */
function and(items: readonly string[]): string {
  return items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/** Items grouped by a key, in first-seen order. */
function groupBy<T>(items: readonly T[], key: (t: T) => string): T[][] {
  const groups = new Map<string, T[]>();
  for (const t of items) groups.set(key(t), [...(groups.get(key(t)) ?? []), t]);
  return [...groups.values()];
}

function entryById(entries: readonly Entry[], id: string): Entry {
  const entry = entries.find((e) => e.id === id);
  if (!entry) throw new Error(`no entry ${id}`);
  return entry;
}

/** What an entry asks for besides age, from the entry itself. */
function rulesFor(entry: Entry, who: AgeLimitExam['who']): string[] {
  const rules = [educationReason(entry)];
  const subjects = subjectsRule(entry);
  if (subjects) rules.push(subjects);
  if (entry.menOnly) rules.push('Men only.');
  else rules.push(who === 'girls' ? 'Boys and girls.' : 'Men and women.');
  if (entry.girlsNote) rules.push(entry.girlsNote);
  if (entry.marital === 'unmarried') rules.push('Unmarried candidates only.');
  if (entry.marital === 'ota') rules.push('Unmarried men; unmarried women, or issueless widows and divorcees.');
  return [...rules, ...entry.notes];
}

export interface AgeLimitSection {
  readonly entryId: string;
  readonly name: string;
  readonly short: string;
  readonly summary: string;
  readonly rows: readonly SittingAhead[];
  readonly rules: readonly string[];
  readonly pyqVault?: Entry['pyqVault'];
  readonly ssb: boolean;
}

export interface AgeLimitView {
  readonly slug: string;
  readonly exam: string;
  readonly path: string;
  readonly title: string;
  readonly description: string;
  readonly answer: readonly string[];
  readonly sections: readonly AgeLimitSection[];
  readonly faq: readonly { readonly q: string; readonly a: string }[];
  readonly notices: readonly Notice[];
  readonly reviewed: IsoDate;
  /** The CDS vs AFCAT page, on the two pages it compares. */
  readonly compare?: { readonly path: string; readonly label: string };
}

/** CDS beside AFCAT, for "age limit for cds and afcat" (D49). Its rows are the two pages' own. */
export const COMPARE = { path: agePath('cds-vs-afcat'), slugs: ['cds', 'afcat'], label: 'CDS vs AFCAT age limits', crumb: 'CDS vs AFCAT' } as const;

const byApplyBy = (a: SittingAhead, b: SittingAhead) => (a.applyBy < b.applyBy ? -1 : a.applyBy > b.applyBy ? 1 : 0);

/**
 * A closed sitting stays while people still search for it (D49): until its exam, or, with no written exam (TES),
 * until a later sitting of the entry opens.
 */
function stillShown(r: SittingAhead, rows: readonly SittingAhead[], today: IsoDate): boolean {
  if (!r.closed || r.exam) return true;
  return !rows.some((x) => x.applyBy > r.applyBy && (x.applyFrom ?? x.applyBy) <= today);
}

function sectionsFor(page: AgeLimitExam, today: IsoDate, entries: readonly Entry[]): AgeLimitSection[] {
  const until = addMonths(today, CLOSE_WITHIN_MONTHS);
  return page.entries.map(({ id, short }) => {
    const entry = entryById(entries, id);
    // Each series' sittings closing within the year, and its next one after (D49): searches run a year ahead.
    const all = entry.series
      .flatMap((s) => {
        const ahead = sittingsAhead(s, today, undefined, { closed: true });
        const after = ahead.find((r) => r.applyBy > until);
        return [...ahead.filter((r) => r.applyBy <= until), ...(after ? [after] : [])];
      })
      .sort(byApplyBy);
    const rows = all.filter((r) => stillShown(r, all, today));
    return { entryId: id, name: entry.name, short, summary: entry.summary, rows, rules: rulesFor(entry, page.who), pyqVault: entry.pyqVault, ssb: entry.ssb };
  });
}

/** Whether applications are closed, open, due, or not yet notified, for the soonest sitting; after a closed one, the next. */
function status(first: SittingAhead, today: IsoDate, next: SittingAhead | undefined): string {
  if (first.closed) {
    const after = next ? ` Next: ${next.label}${next.projected ? ', expected' : ''}.` : '';
    return `Applications closed ${d(first.applyBy)}${first.exam ? `; the exam is on ${d(first.exam)}` : ''}.${after}`;
  }
  // Says what we know, not that no notice exists: a new one can be out before its series is moved to it.
  if (first.projected && first.datedBy) {
    return `Expected: the age range follows ${first.notice.title}, the latest notice read here; the dates are the ${first.datedBy.title}’s. Check the notice before you apply.`;
  }
  if (first.projected) return `Expected: these dates follow ${first.notice.title}, the latest notice read here. Check the new notice before you apply.`;
  if (first.applyFrom && first.applyFrom <= today) return `Applications are open until ${d(first.applyBy)}.`;
  if (first.applyFrom) return `Applications open ${d(first.applyFrom)} and close ${d(first.applyBy)}.`;
  return `Applications close ${d(first.applyBy)}.`;
}

function answerFor(sections: readonly AgeLimitSection[], today: IsoDate): string[] {
  const first = sections[0].rows[0];
  const next = sections[0].rows.find((r) => !r.closed);
  const firsts = sections.map((s) => ({ short: s.short, row: s.rows.find((r) => r.label === first.label) ?? s.rows[0] }));
  if (sections.length === 1) {
    return [`For ${first.label}, you must be born between ${d(first.born[0])} and ${d(first.born[1])}, both days included: aged ${agesText(first.ages)} on ${d(first.ageOn)}.`, status(first, today, next)];
  }
  const parts = groupBy(firsts, (f) => f.row.born.join()).map((g) => `${and(g.map((f) => f.short))}, born ${d(g[0].row.born[0])} to ${d(g[0].row.born[1])}`);
  return [`For ${first.label}: ${parts.join('; ')}. Both days included.`, status(first, today, next)];
}

/** A sitting's exam day: as printed, as a calendar schedules it, or about a month while expected. */
export function examText(r: SittingAhead): string | null {
  if (!r.exam) return null;
  if (r.datedBy) return `${d(r.exam)}, on the ${r.datedBy.title}`;
  return r.projected ? `about ${monthYear(r.exam)}, expected` : d(r.exam);
}

/** When the exam is, for every sitting the page lists, once each. None for an entry with no written exam (TES). */
function whenFaq(page: AgeLimitExam, sections: readonly AgeLimitSection[]): AgeLimitView['faq'] {
  const rows = [...new Map(sections.flatMap((s) => s.rows).map((r) => [r.label, r] as const)).values()].sort(byApplyBy);
  const dates = rows.flatMap((r) => {
    const when = examText(r);
    return when ? [`${r.label}: ${when}.`] : [];
  });
  return dates.length > 0 ? [{ q: `When is the ${page.exam} exam?`, a: dates.join(' ') }] : [];
}

function faqFor(page: AgeLimitExam, sections: readonly AgeLimitSection[], entries: readonly Entry[]): AgeLimitView['faq'] {
  const first = sections[0].rows[0];
  const ages =
    sections.length === 1
      ? `${agesText(first.ages)} years`
      : groupBy(sections, (s) => agesText(s.rows[0].ages)).map((g) => `${and(g.map((s) => s.short))}: ${agesText(g[0].rows[0].ages)}`).join('. ');
  const open = sections.filter((s) => !entryById(entries, s.entryId).menOnly);
  const closed = sections.filter((s) => entryById(entries, s.entryId).menOnly);
  const notes = sections.flatMap((s) => {
    const note = entryById(entries, s.entryId).girlsNote;
    return note ? [sections.length > 1 ? `${s.short}: ${note.charAt(0).toLowerCase()}${note.slice(1)}` : note] : [];
  });
  const yes = closed.length === 0 ? 'Yes.' : open.length === 0 ? `No. ${page.exam} takes men only.` : `Yes, for ${and(open.map((s) => s.short))}. ${and(closed.map((s) => s.short))} take men only.`;
  return [
    {
      q: `What is the age limit for ${page.exam}?`,
      a: `${ages}. Ages are counted on ${d(first.ageOn)} for ${first.label}, not on the exam day.`,
    },
    ...whenFaq(page, sections),
    { q: `Can ${page.who} apply for ${page.exam}?`, a: [yes, ...notes].join(' ') },
    { q: `How many attempts do I have for ${page.exam}?`, a: 'It depends on your date of birth and your class or degree. The attempts calculator works out every sitting you have left.' },
  ];
}

export function ageLimitView(slug: string, today: IsoDate, entries: readonly Entry[]): AgeLimitView {
  const page = AGE_LIMIT_EXAMS.find((p) => p.slug === slug);
  if (!page) throw new Error(`no age-limit page ${slug}`);
  const sections = sectionsFor(page, today, entries);
  const first = sections.map((s) => s.rows[0]).sort((a, b) => (a.applyBy < b.applyBy ? -1 : 1))[0];
  const ordered = [...sections].sort((a, b) => (a.rows[0] === first ? -1 : b.rows[0] === first ? 1 : 0));
  // The year people search by: the exam's, or the course's where there is none (TES).
  const year = (first.exam ?? first.starts).slice(0, 4);
  const answer = answerFor(ordered, today);
  const cited = sections.flatMap((s) => s.rows.flatMap((r) => [r.notice, ...(r.datedBy ? [r.datedBy] : [])]));
  const notices = [...new Map(cited.map((n) => [n.title, n] as const)).values()];
  // "… and Exam Dates" where there is a written exam to date (D49): TES has none.
  const dated = sections.some((s) => s.rows.some((r) => r.exam));
  return {
    slug,
    exam: page.exam,
    path: agePath(slug),
    title: `${page.exam} Age Limit ${year}${dated ? ' and Exam Dates' : ''}`,
    description: `${page.exam} age limit${dated ? ' and exam dates' : ''}: who can apply for ${first.label}, by date of birth to the day, from the official notices.`,
    answer,
    sections,
    faq: faqFor(page, ordered, entries),
    notices,
    reviewed: rulesReadOn(entries),
    ...((COMPARE.slugs as readonly string[]).includes(slug) ? { compare: { path: COMPARE.path, label: COMPARE.label } } : {}),
  };
}

export interface CompareRow {
  readonly exam: string;
  readonly entryId: string;
  /** The academy or branch, as its page names it. */
  readonly name: string;
  readonly ages: string;
  readonly who: 'Men only' | 'Men and women';
  /** The next sitting open to apply for. */
  readonly sitting: SittingAhead;
  /** Its exam's own page. */
  readonly path: string;
}

export interface CompareView {
  readonly path: string;
  readonly title: string;
  readonly description: string;
  readonly answer: readonly string[];
  readonly rows: readonly CompareRow[];
  readonly faq: readonly { readonly q: string; readonly a: string }[];
  readonly notices: readonly Notice[];
  readonly reviewed: IsoDate;
}

/** Every row of one exam, grouped by equal ranges: "19 to 24 for IMA and INA, 20 to 24 for AFA". */
function rangesOf(rows: readonly CompareRow[]): string {
  return groupBy(rows, (r) => r.ages).map((g) => `${g[0].ages} for ${and(g.map((r) => r.name))}`).join(', ');
}

function compareFaq(rows: readonly CompareRow[], exams: readonly string[], entries: readonly Entry[]): CompareView['faq'] {
  const upper = (r: CompareRow) => r.sitting.ages[1];
  const top = [...rows].sort((a, b) => upper(b) - upper(a))[0];
  const other = [...rows].filter((r) => r.exam !== top.exam).sort((a, b) => upper(b) - upper(a))[0];
  const pilots = [rows.find((r) => r.entryId === 'cds-afa')!, rows.find((r) => r.entryId === 'afcat-flying')!];
  const pilotAges = groupBy(pilots, (r) => r.ages).map((g) => `Through ${g.map((r) => `${r.exam} (${r.name})`).join(' or ')}: ${g[0].ages}`).join('. ');
  const cpl = entryById(entries, 'cds-afa').notes.filter((n) => entryById(entries, 'afcat-flying').notes.includes(n)).map((n) => `; ${n.charAt(0).toLowerCase()}${n.slice(1)}`).join('');
  const nda = entryById(entries, 'nda').series[0].anchor.ages;
  const women = exams.map((exam) => {
    const mine = rows.filter((r) => r.exam === exam);
    const open = mine.filter((r) => r.who === 'Men and women').map((r) => r.name);
    const closed = mine.filter((r) => r.who === 'Men only').map((r) => r.name);
    if (open.length === 0) return `${exam}: men only.`;
    return closed.length === 0 ? `${exam}: ${and(open)}.` : `${exam}: ${and(open)} only; ${and(closed)} take men only.`;
  });
  return [
    { q: `Which has the higher age limit, ${and(exams).replace(' and ', ' or ')}?`, a: `${top.exam} ${top.name}, up to ${age(upper(top))}. On ${other.exam}, ${other.name} goes up to ${age(upper(other))}.` },
    { q: 'What is the age limit to become an Air Force pilot?', a: `${pilotAges}${cpl} Through NDA’s Air Force wing: ${agesText(nda)}.` },
    { q: `Can women apply for ${and(exams)}?`, a: women.join(' ') },
  ];
}

export function compareView(today: IsoDate, entries: readonly Entry[]): CompareView {
  const pages = COMPARE.slugs.map((slug) => ageLimitView(slug, today, entries));
  const rows: CompareRow[] = pages.flatMap((p) =>
    p.sections.map((s) => {
      const sitting = s.rows.find((r) => !r.closed)!;
      return { exam: p.exam, entryId: s.entryId, name: s.short, ages: agesText(sitting.ages), who: entryById(entries, s.entryId).menOnly ? 'Men only' : 'Men and women', sitting, path: p.path } as const;
    }),
  );
  const exams = pages.map((p) => p.exam);
  const first = rows.map((r) => r.sitting).sort(byApplyBy)[0];
  const cited = rows.flatMap((r) => [r.sitting.notice, ...(r.sitting.datedBy ? [r.sitting.datedBy] : [])]);
  return {
    path: COMPARE.path,
    title: `${exams.join(' vs ')} Age Limit ${(first.exam ?? first.starts).slice(0, 4)}`,
    description: `${exams.join(' vs ')} age limit: ${and(rows.filter((r) => r.exam === exams[0]).map((r) => r.name))} beside ${exams[1]} ${and(rows.filter((r) => r.exam === exams[1]).map((r) => r.name))}, by date of birth, from the notices.`,
    answer: [
      exams.map((exam) => `${exam}: ${rangesOf(rows.filter((r) => r.exam === exam))}.`).join(' '),
      'Ages are counted on the day the course starts. Below, the birth dates for the next sitting of each, to the day.',
    ],
    rows,
    faq: compareFaq(rows, exams, entries),
    notices: [...new Map(cited.map((n) => [n.title, n] as const)).values()],
    reviewed: rulesReadOn(entries),
  };
}

/** The CDS vs AFCAT page as an article with its FAQ, breadcrumbed through the hub. */
export function compareJsonLd(v: CompareView) {
  return ageLimitJsonLd({ ...v, exam: COMPARE.crumb });
}

/** Article, FAQ and breadcrumbs. The FAQ is the page's own list, so the two cannot drift. */
export function ageLimitJsonLd(v: Pick<AgeLimitView, 'path' | 'title' | 'description' | 'reviewed' | 'faq' | 'exam'>) {
  const url = `${SITE_URL}${v.path}`;
  const org = { '@id': `${SITE_URL}/#org` };
  return {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'Article', headline: v.title, description: v.description, dateModified: v.reviewed, inLanguage: 'en-IN', mainEntityOfPage: url, author: org, publisher: org },
      { '@type': 'FAQPage', mainEntity: v.faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'CadetPrep', item: SITE_URL },
          { '@type': 'ListItem', position: 2, name: 'Age limits', item: `${SITE_URL}${AGE_LIMIT_HUB.path}` },
          { '@type': 'ListItem', position: 3, name: v.exam, item: url },
        ],
      },
    ],
  };
}

export interface HubRow {
  readonly exam: string;
  readonly path: string;
  readonly ages: string;
  readonly next: string;
  readonly expected: boolean;
  /** Where to practise its written exam on PYQ Vault (D44, D48): each entry's link, once. */
  readonly practise: readonly { readonly href: string; readonly label: string }[];
}

export function hubView(today: IsoDate, entries: readonly Entry[]): { readonly rows: readonly HubRow[]; readonly reviewed: IsoDate } {
  const rows = AGE_LIMIT_EXAMS.map((page) => {
    const v = ageLimitView(page.slug, today, entries);
    const groups = groupBy(v.sections, (s) => agesText(s.rows[0].ages));
    const ages = groups.length === 1 ? agesText(v.sections[0].rows[0].ages) : groups.map((g) => `${agesText(g[0].rows[0].ages)} (${g.map((s) => s.short).join(', ')})`).join(', ');
    // The next sitting open to apply for: a closed one is the page's, not the hub's.
    const first = v.sections.map((s) => s.rows.find((r) => !r.closed)!).sort(byApplyBy)[0];
    const practise = [...new Map(v.sections.flatMap((s) => (s.pyqVault ? [[s.pyqVault.path, s.pyqVault] as const] : []))).values()]
      .map((p) => ({ href: `${PYQ_VAULT}${p.path}`, label: p.label }));
    return { exam: page.exam, path: v.path, ages, next: first.label, expected: first.projected, practise };
  });
  return { rows, reviewed: rulesReadOn(entries) };
}

export function hubJsonLd(hub: ReturnType<typeof hubView>) {
  const url = `${SITE_URL}${AGE_LIMIT_HUB.path}`;
  return {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'CollectionPage', name: AGE_LIMIT_HUB.title, description: AGE_LIMIT_HUB.description, url, dateModified: hub.reviewed, inLanguage: 'en-IN', publisher: { '@id': `${SITE_URL}/#org` } },
      { '@type': 'ItemList', itemListElement: hub.rows.map((r, i) => ({ '@type': 'ListItem', position: i + 1, name: `${r.exam} age limit`, url: `${SITE_URL}${r.path}` })) },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'CadetPrep', item: SITE_URL },
          { '@type': 'ListItem', position: 2, name: 'Age limits', item: url },
        ],
      },
    ],
  };
}
