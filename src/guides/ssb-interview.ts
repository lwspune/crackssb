import { SITE_URL } from '@/lib/site.ts';
import { INSTRUMENT_CONFIGS } from '@/runner/modes.ts';
import type { RunnerConfig } from '@/runner/modes.ts';
import { INSTRUMENT_SPECS } from '@/scoring/thresholds.ts';
import { BRAND } from '@/ui/brand.ts';
import { SSB_DAYS, entriesForDay } from '@/ui/catalog.ts';
import type { CatalogEntry } from '@/ui/catalog.ts';
import { OLQ_GROUPS, olqLabel } from '@/ui/olq.ts';

/**
 * The first public guide (D43): the SSB, day by day. Official facts cite the
 * UPSC notification; every timing comes from the runner's config, every
 * standard from thresholds.ts, every test from the catalogue, so the guide
 * cannot disagree with the tests we run. No byline (owner).
 */

const UPSC = 'upsc';

function duration(seconds: number): string {
  return seconds < 60 ? `${seconds} s` : `${seconds / 60} min`;
}

const PHASE_WORD = { show: 'look', note: 'note', write: 'story' } as const;
const UNIT: Partial<Record<string, string>> = { tat: 'pictures', wat: 'words', srt: 'situations', sdt: 'paragraphs' };

/** Where the runner's config is ours, not the SSB's: our OIR is a 40-question mock, and the notice publishes no count or time. */
const OWN_FORMAT: Partial<Record<string, string>> = { oir: 'Multiple choice, timed' };

/** A test's shape from its runner config. */
function formatFrom(id: string, config: RunnerConfig): string | null {
  const count = 'itemCount' in config && config.itemCount > 1 ? `${config.itemCount} ${UNIT[id]} · ` : '';
  switch (config.mode) {
    case 'stimulus_write':
      return count + config.phases.map((p) => `${duration(p.seconds)} ${PHASE_WORD[p.phase]}`).join(' · ');
    case 'forced_sequence':
      return `${count}${duration(config.secondsPerItem)} each`;
    case 'booklet':
    case 'free_write':
      return count + duration(config.timeLimitSeconds);
    case 'speak':
      return `${duration(config.prepSeconds)} to prepare · ${duration(config.speakSeconds)} to speak`;
    default:
      return null;
  }
}

/** What the candidate does in each test, in one line. Every catalogue entry needs one (tested). */
const DOES: Readonly<Record<string, string>> = {
  oir: 'Multiple-choice reasoning, verbal and non-verbal.',
  ppdt: 'A hazy picture: note who is in it, write a story, then narrate it and agree one story as a group.',
  tat: 'A picture, then a story, twelve times. The last slide is blank: that story is entirely yours.',
  wat: 'A word flashes up; write the first sentence it brings to mind.',
  srt: 'Everyday situations in a booklet; write a brief reaction to each.',
  sdt: 'What your parents, teachers, friends and you think of you, and who you want to become.',
  gd: 'The group discusses a topic while the GTO watches.',
  gpe: 'A problem on a terrain model: write your own plan, then agree one as a group.',
  lecturette: 'A short talk to the group on a topic from a card.',
  pgt: 'Obstacles the group crosses together, under rules about what may touch the ground.',
  hgt: 'The same kind of obstacle with half the group, so each voice counts more.',
  individual_obstacles: 'A course of obstacles on your own, against the clock.',
  command_task: 'You lead an obstacle, with helpers you choose.',
  snake_race: 'The whole group races over obstacles carrying one load.',
  fgt: 'A last group obstacle, under the same rules.',
  piq: 'The form about you, your family and your record, filled in at the board.',
  interview: 'One to one with the Interviewing Officer, about you and your PIQ.',
  conference: 'The whole board meets you briefly, then decides.',
};

function testRow(e: CatalogEntry) {
  const config = e.instruments[0] ? INSTRUMENT_CONFIGS[e.instruments[0]] : undefined;
  return { id: e.id, name: e.name, short: e.short, does: DOES[e.id] ?? '', format: OWN_FORMAT[e.id] ?? (config && formatFrom(e.id, config)) ?? e.summary };
}

const { tat, wat, srt, sdt } = INSTRUMENT_SPECS;

export const SSB_GUIDE = {
  path: '/ssb-interview',
  title: 'The SSB interview, day by day',
  description: 'The SSB interview in five days: OIR and PPDT screening, psychology tests, GTO tasks, the interview and the conference. Each test, its timing, how marks are given.',
  reviewed: '2026-10-22',
  answer: [
    'The SSB interview is a five-day, two-stage assessment of officer-like qualities. Day 1 screens everyone with a reasoning test (OIR) and a picture story (PPDT); only those shortlisted stay.',
    'Over the next four days a psychologist, a group testing officer and an interviewing officer each assess you, and the whole board decides at a final conference.',
  ],
  facts: [
    { label: 'Stages', value: 'Two. Only those who clear stage I sit stage II.', source: UPSC },
    { label: 'Days', value: '5: screening on the day you report, then 4 days of stage II.', source: UPSC },
    { label: 'Stage I', value: 'Officer Intelligence Rating (OIR) tests and the Picture Perception and Description Test (PP&DT).', source: UPSC },
    { label: 'Stage II', value: 'Psychology tests, Group Testing Officer tasks, the interview and the conference.', source: UPSC },
    { label: 'Assessors', value: 'Interviewing Officer, Group Testing Officer, Psychologist.', source: UPSC },
    { label: 'Marks (NDA)', value: '900 at the SSB, as many as the written exam.', source: UPSC },
    { label: 'Result', value: 'Recommended or Not Recommended.', source: UPSC },
  ],
  days: SSB_DAYS.map(({ day, title, summary }) => ({ day, title, summary, tests: entriesForDay(day).map(testRow) })),
  daysNote: 'Inside stage II the order can vary by board; the conference always comes last. Timings are as candidates report them: the notice publishes none.',
  olqs: OLQ_GROUPS.map((g) => ({ factor: g.factor, qualities: g.olqs.map(olqLabel) })),
  marking: [
    'Each assessor marks you on everything you did across the tests, not test by test: no test has a weight of its own.',
    'The conference adds marks, from your performance in the three techniques and the board’s decision. All of these weigh equally.',
    'The tests look for officer-like qualities and whether they can be trained.',
  ],
  standards: [
    `TAT: write all ${tat.attemptTarget} stories. An unwritten story is a gap in what the psychologist can see.`,
    `WAT: answer all ${wat.items} words. Blanks are counted, page by page.`,
    `SRT: answer ${srt.attemptTarget} or more of the ${srt.items}, briefly. Few candidates reach it without practice.`,
    `SDT: about ${sdt.minWordsPerResponse} words under each of the ${sdt.items} paragraphs, honest and in your own voice.`,
    'Everywhere: no memorised stories or sentences. Assessors have read them all before, and they hide the very qualities they are looking for.',
  ],
  faq: [
    { q: 'How many days does the SSB interview take?', a: 'Five. Stage I screening is on the day you report; those shortlisted stay for four days of stage II.' },
    { q: 'Can you be sent back on day 1?', a: 'Yes. Only candidates shortlisted on their OIR and PP&DT performance go on to stage II.' },
    { q: 'Who assesses you at the SSB?', a: 'Three assessors: the Interviewing Officer, the Group Testing Officer and the Psychologist. The whole board then meets you at the conference.' },
    { q: 'How are SSB marks given?', a: 'No test has a separate weight. Each assessor marks your whole performance, the conference adds marks, and all of these weigh equally. For NDA the SSB carries 900 marks.' },
    { q: 'What is the SSB looking for?', a: 'Officer-like qualities, commonly listed as fifteen in four groups, and whether you can be trained to build on them.' },
    { q: 'Should you memorise TAT stories or WAT sentences?', a: 'No. Assessors recognise memorised answers, and they say nothing about you. Practise writing your own, on the clock.' },
  ],
  sources: [
    { id: UPSC, label: 'UPSC, NDA & NA Examination (II) 2026 notice: Appendix I and “Intelligence and Personality Test”', url: 'https://www.upsc.gov.in/sites/default/files/Notif-NDA-II-2026-Engl-200526.pdf' },
  ],
} as const;

/** Article, FAQ and breadcrumbs as schema.org data. The FAQ is the page's own list, so the two cannot drift. */
export function guideJsonLd() {
  const url = `${SITE_URL}${SSB_GUIDE.path}`;
  const org = { '@id': `${SITE_URL}/#org` };
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Article',
        headline: SSB_GUIDE.title,
        description: SSB_GUIDE.description,
        dateModified: SSB_GUIDE.reviewed,
        datePublished: SSB_GUIDE.reviewed,
        inLanguage: 'en-IN',
        author: org,
        publisher: org,
        mainEntityOfPage: url,
      },
      {
        '@type': 'FAQPage',
        mainEntity: SSB_GUIDE.faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: BRAND.name, item: SITE_URL },
          { '@type': 'ListItem', position: 2, name: 'SSB interview', item: url },
        ],
      },
    ],
  };
}
