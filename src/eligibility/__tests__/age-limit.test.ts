import { describe, it, expect } from 'vitest';
import { PUBLIC_PAGES } from '@/lib/auth/routing.ts';
import { SITE_URL } from '@/lib/site.ts';
import { AGE_LIMIT_EXAMS, AGE_LIMIT_HUB, COMPARE, ageLimitJsonLd, ageLimitView, compareJsonLd, compareView, hubJsonLd, hubView } from '../age-limit.ts';
import { addDays } from '../dates.ts';
import { checkEligibility } from '../engine.ts';
import type { Profile } from '../engine.ts';
import { ENTRIES } from './fixture.ts';

/** The age-limit pages: one per exam people search for, every date from the notices through the engine. */
const TODAY = '2026-11-30';
const view = (slug: string) => ageLimitView(slug, TODAY, ENTRIES);
const views = AGE_LIMIT_EXAMS.map((e) => view(e.slug));

describe('AGE_LIMIT_EXAMS', () => {
  it('covers every entry the calculator knows, each on exactly one page', () => {
    expect(AGE_LIMIT_EXAMS.flatMap((e) => e.entries.map((x) => x.id)).sort()).toEqual(ENTRIES.map((e) => e.id).sort());
  });

  it('puts the hub and every page in the sitemap', () => {
    expect(PUBLIC_PAGES).toContain(AGE_LIMIT_HUB.path);
    for (const v of views) expect(PUBLIC_PAGES).toContain(v.path);
  });

  it('shows closed sittings whose exam is ahead, those closing in the next twelve months, and one more of each series, soonest first', () => {
    for (const v of views) {
      for (const s of v.sections) {
        expect(s.rows.length).toBeGreaterThan(0);
        const beyond = s.rows.filter((r) => r.applyBy > '2027-11-30');
        // One sitting past the year for each series (D49), so "CDS 2028" finds its page: expected, as no notice has it yet.
        expect(beyond, s.entryId).toHaveLength(ENTRIES.find((e) => e.id === s.entryId)!.series.length);
        for (const r of beyond) expect(r.projected, r.label).toBe(true);
        for (const r of s.rows) {
          if (r.closed) expect(r.applyBy < TODAY && (r.exam ?? r.starts) >= TODAY, r.label).toBe(true);
          else expect(r.applyBy >= TODAY, r.label).toBe(true);
        }
        expect(s.rows.map((r) => r.applyBy)).toEqual([...s.rows.map((r) => r.applyBy)].sort());
      }
    }
  });
});

describe('ageLimitView', () => {
  it('answers NDA in its first line, from the next sitting’s own notice', () => {
    const v = view('nda');
    expect(v.title).toBe('NDA Age Limit 2027 and Exam Dates');
    expect(v.sections[0].rows.map((r) => r.label)).toEqual(['NDA (I) 2027', 'NDA (II) 2027', 'NDA (I) 2028', 'NDA (II) 2028']);
    const first = v.sections[0].rows[0];
    expect(first).toMatchObject({ born: ['2008-07-01', '2011-07-01'], ages: [16.5, 19.5], ageOn: '2028-01-01', projected: false });
    expect(v.answer[0]).toBe('For NDA (I) 2027, you must be born between 1 Jul 2008 and 1 Jul 2011, both days included: aged 16½ to 19½ on 1 Jan 2028.');
    expect(v.answer[1]).toBe('Applications open 2 Dec 2026 and close 22 Dec 2026.');
  });

  it('never says no notice exists: a new one can be out before its series is moved to it', () => {
    for (const v of views) expect(JSON.stringify(v)).not.toMatch(/no notice/i);
  });

  it('names the class beside each note on girls’ seats when a page has two', () => {
    expect(view('rms').faq.find((f) => /girls/.test(f.q))!.a).toBe('Yes. Class 6: seats for girls: 10%, at most 30 across the five schools. Class 9: seats for girls: 10% of the total.');
  });

  it('lists CDS (I) 2028, a year past the notice, as expected: the new notice’s ranges a year on', () => {
    const rows = view('cds').sections[0].rows;
    expect(rows.map((r) => r.label)).toEqual(['CDS (I) 2027', 'CDS (II) 2027', 'CDS (I) 2028', 'CDS (II) 2028']);
    expect(rows[2]).toMatchObject({ projected: true, born: ['2005-01-01', '2010-01-01'], ageOn: '2029-01-01' });
  });

  it('groups academies with the same range in the CDS answer', () => {
    expect(view('cds').answer[0]).toBe(
      'For CDS (I) 2027: IMA and INA, born 1 Jan 2004 to 1 Jan 2009; AFA, born 1 Jan 2004 to 1 Jan 2008; OTA, born 1 Jan 2003 to 1 Jan 2009. Both days included.',
    );
  });

  it('says when a notified sitting is open now', () => {
    const v = view('sainik-school');
    expect(v.sections[0].rows[0]).toMatchObject({ label: 'AISSEE 2027', projected: false });
    expect(v.answer[1]).toBe('Applications are open until 2 Dec 2026.');
  });

  it('gives AFCAT 01/2027 from its notice, open now, not expected', () => {
    const v = view('afcat');
    expect(v.sections[0].rows[0]).toMatchObject({ label: 'AFCAT 01/2027', projected: false, applyBy: '2026-12-11' });
    expect(v.answer[1]).toBe('Applications are open until 11 Dec 2026.');
  });

  it('agrees with the calculator at both ends of every range, and a day outside', () => {
    const anyone = (dob: string, gender: Profile['gender']): Profile => ({ dob, gender, marital: 'unmarried', stage: { kind: 'graduate' }, stream: 'pcm', degree: 'engineering' });
    const schoolchild = (dob: string, cls: number): Profile => ({ dob, gender: 'male', stage: { kind: 'school', cls } });
    for (const v of views) {
      for (const s of v.sections) {
        const id = s.entryId;
        const entry = ENTRIES.find((e) => e.id === id)!;
        // A school entry needs the right class on the day applications close; an officer entry, a graduate.
        const who = (dob: string) => (entry.group === 'school' ? schoolchild(dob, entry.education.kind === 'class' ? entry.education.atLeast : 12) : anyone(dob, entry.menOnly ? 'male' : 'female'));
        const labels = (dob: string) => checkEligibility(who(dob), TODAY, ENTRIES).find((r) => r.entry.id === id)!.sittings.map((x) => x.label);
        // A closed sitting is past the calculator, which lists only what can still be applied for.
        for (const r of s.rows.filter((x) => !x.closed)) {
          expect(labels(r.born[0]), `${r.label} ${id} first day`).toContain(r.label);
          expect(labels(r.born[1]), `${r.label} ${id} last day`).toContain(r.label);
          expect(labels(addDays(r.born[0], -1)), `${r.label} ${id} day before`).not.toContain(r.label);
          expect(labels(addDays(r.born[1], 1)), `${r.label} ${id} day after`).not.toContain(r.label);
        }
      }
    }
  });

  it('answers whether women and girls may apply from the entries', () => {
    const girls = (slug: string) => view(slug).faq.find((f) => /women|girls/.test(f.q))!.a;
    expect(girls('cds')).toMatch(/^Yes, for OTA\. IMA, INA and AFA take men only\./);
    expect(girls('nda')).toMatch(/^Yes\./);
    expect(girls('army-tes')).toMatch(/^No\. Army TES takes men only\./);
  });

  it('lists every notice its sittings cite, the calendars that date them, and the date the rules were read', () => {
    for (const v of views) {
      const cited = new Set(v.sections.flatMap((s) => s.rows.flatMap((r) => [r.notice.title, ...(r.datedBy ? [r.datedBy.title] : [])])));
      expect(new Set(v.notices.map((n) => n.title))).toEqual(cited);
      expect(v.reviewed).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it('makes no claim the honest-claims policy forbids, and stays short', () => {
    for (const v of views) {
      const copy = JSON.stringify(v);
      expect(copy).not.toMatch(/\bfree\b|\bAI\b|guarantee|assured|100 ?%|sure[- ]shot/i);
      expect(v.description.length).toBeLessThanOrEqual(160);
      const words = [...v.answer, ...v.faq.flatMap((f) => [f.q, f.a]), ...v.sections.flatMap((s) => s.rules)].join(' ').split(/\s+/).length;
      expect(words).toBeLessThan(600);
    }
  });

  it('refuses a page that does not exist', () => {
    expect(() => view('navy')).toThrow(/navy/);
  });
});

describe('exam dates (D49)', () => {
  it('titles every page with a written exam "… and Exam Dates", and TES, which has none, without', () => {
    expect(views.map((v) => v.title)).toEqual([
      'NDA Age Limit 2027 and Exam Dates', 'CDS Age Limit 2027 and Exam Dates', 'AFCAT Age Limit 2027 and Exam Dates', 'Army TES Age Limit 2027',
      'Sainik School Age Limit 2027 and Exam Dates', 'RMS Age Limit 2026 and Exam Dates', 'RIMC Age Limit 2026 and Exam Dates',
    ]);
    expect(view('nda').description).toBe('NDA age limit and exam dates: who can apply for NDA (I) 2027, by date of birth to the day, from the official notices.');
  });

  it('answers when the exam is: printed dates as printed, the calendar’s named, the rest about a month and expected', () => {
    const faq = view('nda').faq;
    expect(faq[1]).toEqual({
      q: 'When is the NDA exam?',
      a: 'NDA (I) 2027: 11 Apr 2027. NDA (II) 2027: 19 Sep 2027, on the UPSC Annual Calendar 2027. NDA (I) 2028: about Apr 2028, expected. NDA (II) 2028: about Sep 2028, expected.',
    });
    expect(view('army-tes').faq.some((f) => /When is/.test(f.q))).toBe(false);
  });

  it('says whose dates a calendar-dated sitting carries when it leads the page', () => {
    const v = ageLimitView('nda', '2027-04-12', ENTRIES);
    expect(v.sections[0].rows[0]).toMatchObject({ label: 'NDA (II) 2027', projected: true });
    expect(v.answer[1]).toBe('Expected: the age range follows UPSC Examination Notice 10/2026-NDA-II, the latest notice read here; the dates are the UPSC Annual Calendar 2027’s. Check the notice before you apply.');
  });
});

describe('a sitting whose applications have closed (D49)', () => {
  const DEC3 = '2026-12-03';

  it('stays on its page until its exam, named in the title and answered first, with the next sitting after it', () => {
    const v = ageLimitView('sainik-school', DEC3, ENTRIES);
    expect(v.title).toBe('Sainik School Age Limit 2027 and Exam Dates');
    expect(v.sections[0].rows.slice(0, 2).map((r) => [r.label, r.closed, r.projected])).toEqual([['AISSEE 2027', true, false], ['AISSEE 2028', false, true]]);
    expect(v.answer).toEqual([
      'For AISSEE 2027: Class 6, born 1 Apr 2015 to 31 Mar 2017; Class 9, born 1 Apr 2012 to 31 Mar 2014. Both days included.',
      'Applications closed 2 Dec 2026; the exam is on 25 Jan 2027. Next: AISSEE 2028, expected.',
    ]);
  });

  it('leaves the day after its exam', () => {
    const v = ageLimitView('sainik-school', '2027-01-26', ENTRIES);
    expect(v.sections[0].rows[0].label).toBe('AISSEE 2028');
    expect(v.title).toBe('Sainik School Age Limit 2028 and Exam Dates');
  });

  it('with no written exam, stays until the next sitting opens: TES-57 until TES-58 does', () => {
    const v = ageLimitView('army-tes', DEC3, ENTRIES);
    expect(v.title).toBe('Army TES Age Limit 2027');
    expect(v.sections[0].rows.map((r) => r.label)).toEqual(['TES-57', 'TES-58', 'TES-59', 'TES-60', 'TES-61']);
    expect(v.sections[0].rows[0].closed).toBe(true);
    expect(v.answer[1]).toBe('Applications closed 12 Nov 2026. Next: TES-58, expected.');
    expect(ageLimitView('army-tes', '2027-05-12', ENTRIES).sections[0].rows[0].label).toBe('TES-57');
    expect(ageLimitView('army-tes', '2027-05-13', ENTRIES).sections[0].rows[0].label).toBe('TES-58');
  });

  it('is not the hub’s next sitting: that is the next one open to apply', () => {
    const row = (slug: string) => hubView(DEC3, ENTRIES).rows[AGE_LIMIT_EXAMS.findIndex((e) => e.slug === slug)];
    expect(row('sainik-school')).toMatchObject({ next: 'AISSEE 2028', expected: true });
    expect(row('army-tes')).toMatchObject({ next: 'TES-58', expected: true });
  });
});

describe('ageLimitJsonLd', () => {
  const v = view('nda');
  const graph = ageLimitJsonLd(v)['@graph'];
  const node = (type: string) => graph.find((n) => n['@type'] === type) as Record<string, unknown>;

  it('is an article by the organisation, dated by when the rules were read', () => {
    expect(node('Article')).toMatchObject({ headline: v.title, dateModified: v.reviewed, mainEntityOfPage: `${SITE_URL}${v.path}`, publisher: { '@id': `${SITE_URL}/#org` } });
  });

  it('carries the FAQ exactly as the page shows it', () => {
    expect(node('FAQPage').mainEntity).toEqual(v.faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })));
  });

  it('has breadcrumbs from home through the hub to the page', () => {
    const items = node('BreadcrumbList').itemListElement as { position: number; item: string }[];
    expect(items.map((i) => [i.position, i.item])).toEqual([[1, SITE_URL], [2, `${SITE_URL}/age-limit`], [3, `${SITE_URL}/age-limit/nda`]]);
  });
});

describe('hubView', () => {
  const hub = hubView(TODAY, ENTRIES);

  it('has one row per exam, linking to its page, with its next sitting', () => {
    expect(hub.rows.map((r) => r.path)).toEqual(AGE_LIMIT_EXAMS.map((e) => `/age-limit/${e.slug}`));
    expect(hub.rows[AGE_LIMIT_EXAMS.findIndex((e) => e.slug === 'nda')]).toMatchObject({ exam: 'NDA', ages: '16½ to 19½', next: 'NDA (I) 2027', expected: false });
    expect(hub.rows[AGE_LIMIT_EXAMS.findIndex((e) => e.slug === 'cds')].ages).toBe('19 to 24 (IMA, INA), 20 to 24 (AFA), 19 to 25 (OTA)');
  });

  it('sends each exam’s written exam to PYQ Vault, every entry’s link once (D48)', () => {
    const row = (slug: string) => hub.rows[AGE_LIMIT_EXAMS.findIndex((e) => e.slug === slug)];
    expect(row('nda').practise).toEqual([{ href: 'https://www.pyqvault.com/mock/exam/nda', label: 'NDA mocks' }]);
    expect(row('cds').practise).toEqual([{ href: 'https://www.pyqvault.com/mock/exam/cds', label: 'CDS mocks' }]);
    expect(row('rms').practise.map((p) => p.label)).toEqual(['RMS CET Class 6 papers', 'RMS CET Class 9 mocks']);
    const hrefs = hub.rows.flatMap((r) => r.practise.map((p) => p.href));
    expect(new Set(hrefs).size).toBe(hrefs.length);
    for (const e of ENTRIES) expect(hrefs).toContain(`https://www.pyqvault.com${e.pyqVault!.path}`);
  });

  it('is breadcrumbed and lists the pages for search engines', () => {
    const graph = hubJsonLd(hub)['@graph'];
    const list = graph.find((n) => n['@type'] === 'ItemList') as { itemListElement: { url: string }[] };
    expect(list.itemListElement.map((i) => i.url)).toEqual(hub.rows.map((r) => `${SITE_URL}${r.path}`));
  });
});

describe('compareView: CDS vs AFCAT (D49)', () => {
  const v = compareView(TODAY, ENTRIES);

  it('is a public page under the hub, linked from the hub and from both exams’ pages', () => {
    expect(COMPARE.path).toBe('/age-limit/cds-vs-afcat');
    expect(PUBLIC_PAGES).toContain(COMPARE.path);
    expect(view('cds').compare).toEqual({ path: COMPARE.path, label: 'CDS vs AFCAT age limits' });
    expect(view('afcat').compare).toEqual({ path: COMPARE.path, label: 'CDS vs AFCAT age limits' });
    expect(view('nda').compare).toBeUndefined();
    expect(v.title).toBe('CDS vs AFCAT Age Limit 2027');
    expect(v.description.length).toBeLessThanOrEqual(160);
  });

  it('has one row per academy and branch, each the next sitting open to apply for, from the same views as their pages', () => {
    expect(v.rows.map((r) => [r.exam, r.name, r.ages, r.who])).toEqual([
      ['CDS', 'IMA', '19 to 24', 'Men only'],
      ['CDS', 'INA', '19 to 24', 'Men only'],
      ['CDS', 'AFA', '20 to 24', 'Men only'],
      ['CDS', 'OTA', '19 to 25', 'Men and women'],
      ['AFCAT', 'Flying', '20 to 24', 'Men and women'],
      ['AFCAT', 'Ground Duty', '20 to 26', 'Men and women'],
    ]);
    const cds = view('cds').sections;
    expect(v.rows[0].sitting).toEqual(cds[0].rows.find((r) => !r.closed));
    expect(v.rows[4].sitting.label).toBe('AFCAT 01/2027');
    expect(v.rows[0].path).toBe('/age-limit/cds');
    expect(v.rows[5].path).toBe('/age-limit/afcat');
  });

  it('answers first, by exam, grouping equal ranges', () => {
    expect(v.answer[0]).toBe('CDS: 19 to 24 for IMA and INA, 20 to 24 for AFA, 19 to 25 for OTA. AFCAT: 20 to 24 for Flying, 20 to 26 for Ground Duty.');
  });

  it('answers the questions people ask, from the entries', () => {
    expect(v.faq.map((f) => f.q)).toEqual([
      'Which has the higher age limit, CDS or AFCAT?',
      'What is the age limit to become an Air Force pilot?',
      'Can women apply for CDS and AFCAT?',
    ]);
    expect(v.faq[0].a).toBe('AFCAT Ground Duty, up to 26. On CDS, OTA goes up to 25.');
    expect(v.faq[1].a).toBe('Through CDS (AFA) or AFCAT (Flying): 20 to 24; a commercial pilot licence raises the upper age to 26. Through NDA’s Air Force wing: 16½ to 19½.');
    expect(v.faq[2].a).toBe('CDS: OTA only; IMA, INA and AFA take men only. AFCAT: Flying and Ground Duty.');
  });

  it('cites every notice its rows use, and makes no claim the honest-claims policy forbids', () => {
    expect(new Set(v.notices.map((n) => n.title))).toEqual(new Set(v.rows.map((r) => r.sitting.notice.title)));
    expect(JSON.stringify(v)).not.toMatch(/free|AI|guarantee|assured|100 ?%|sure[- ]shot|no notice/i);
  });

  it('is an article with its FAQ and breadcrumbs through the hub', () => {
    const graph = compareJsonLd(v)['@graph'];
    const node = (type: string) => graph.find((n) => n['@type'] === type) as Record<string, unknown>;
    expect(node('Article')).toMatchObject({ headline: v.title, mainEntityOfPage: `${SITE_URL}${COMPARE.path}` });
    expect(node('FAQPage').mainEntity).toEqual(v.faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })));
    const items = node('BreadcrumbList').itemListElement as { item: string }[];
    expect(items.map((i) => i.item)).toEqual([SITE_URL, `${SITE_URL}/age-limit`, `${SITE_URL}${COMPARE.path}`]);
  });
});
