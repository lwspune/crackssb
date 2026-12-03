import { SITE_URL } from '@/lib/site.ts';
import { BRAND } from '@/ui/brand.ts';
import type { Entry, Notice } from './entries.ts';
import { rulesReadOn } from './series.ts';

/**
 * The attempts calculator's page (D44, renamed and given a lead form 2026-11-30): its words, its FAQ and its
 * structured data. The answer comes first; every rule is the notices' (entries.ts), and the page lists every
 * notice it uses. It says what is kept, and by whom, before anyone types a number.
 */
export const ATTEMPTS_PAGE = {
  path: '/attempts-calculator',
  title: 'NDA, CDS and Defence Attempts Calculator',
  heading: 'How many attempts do you have?',
  description:
    'Attempts calculator for NDA, CDS, AFCAT, Army TES, Sainik Schools (AISSEE), RMS and RIMC: every sitting left by date of birth and class, from the official notices.',
  answer: [
    'Enter your date of birth and where you study. See every sitting left for NDA, CDS, AFCAT, Army TES, Sainik Schools, RMS and RIMC, from the latest official notices.',
    'We ask for the candidate’s name, a mobile number and city, and CadetPrep keeps them with your answers to contact you about preparation.',
  ],
  how: [
    'Age is checked against the birth dates each notice prints, to the day.',
    'Schooling is checked on the day applications close. Appearing in Class 12 counts for NDA; the final year of a degree counts for CDS and AFCAT.',
    'A sitting is marked expected when its dates follow the latest notice read here, moved on a year or more. Read the new notice before you apply.',
    'Marks, medical and physical standards are not checked.',
  ],
  faq: [
    {
      q: 'How many attempts are there for NDA?',
      a: 'UPSC sets no limit on attempts; the age range decides. NDA is held twice a year and each sitting takes a three-year range of birth dates, so age alone allows six sittings, seven for a few birthdays. You must also be in Class 12 or past it when you apply, so a candidate in Class 12 at the usual age gets three or four.',
    },
    {
      q: 'How many attempts are there for CDS?',
      a: 'No limit on attempts either. The IMA and the Naval Academy take ages 19 to 24, the Air Force Academy 20 to 24 and OTA 19 to 25, twice a year, from the final year of a degree.',
    },
    {
      q: 'Is the age counted on the day of the exam?',
      a: 'No. Each notice prints a range of birth dates, counted from the day the course starts (31 March of the admission year for Sainik Schools and RMS). This calculator uses those dates exactly.',
    },
    {
      q: 'Can girls apply to Sainik Schools, RMS and RIMC?',
      a: 'Yes. All three admit girls, on a set share of seats: about 10 a term at RIMC, 10% at RMS, and a share at each Sainik School listed in the AISSEE bulletin.',
    },
  ],
} as const;

/** Every notice the entries use, once each, in the order the entries cite them. */
export function noticesCited(entries: readonly Entry[]): Notice[] {
  const seen = new Map<string, Notice>();
  const all = entries.flatMap((e) => e.series.flatMap((s) => [s.notice, ...Object.values(s.schedule ?? {}).map((x) => x.source)]));
  for (const n of all) if (!seen.has(n.title)) seen.set(n.title, n);
  return [...seen.values()];
}

/** The calculator, its FAQ and breadcrumbs as schema.org data. No `offers`: no price has been decided (D43). */
export function calculatorJsonLd(entries: readonly Entry[]) {
  const url = `${SITE_URL}${ATTEMPTS_PAGE.path}`;
  const org = { '@id': `${SITE_URL}/#org` };
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebApplication',
        name: ATTEMPTS_PAGE.title,
        description: ATTEMPTS_PAGE.description,
        url,
        applicationCategory: 'EducationalApplication',
        operatingSystem: 'Any',
        inLanguage: 'en-IN',
        dateModified: rulesReadOn(entries),
        publisher: org,
      },
      {
        '@type': 'FAQPage',
        mainEntity: ATTEMPTS_PAGE.faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: BRAND.name, item: SITE_URL },
          { '@type': 'ListItem', position: 2, name: 'Attempts calculator', item: url },
        ],
      },
    ],
  };
}
