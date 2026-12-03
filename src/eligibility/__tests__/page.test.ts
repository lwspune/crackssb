import { describe, it, expect } from 'vitest';
import { PUBLIC_PAGES } from '@/lib/auth/routing.ts';
import { SITE_URL } from '@/lib/site.ts';
import { ENTRIES } from './fixture.ts';
import { ATTEMPTS_PAGE, calculatorJsonLd, noticesCited } from '../page.ts';

/** The calculator's public page (D44): its words, what it tells search engines, and its sources. */
describe('ATTEMPTS_PAGE', () => {
  it('is a public page, so it is in the sitemap', () => {
    expect(PUBLIC_PAGES).toContain(ATTEMPTS_PAGE.path);
  });

  it('names every entry it covers in its opening line', () => {
    const lead = ATTEMPTS_PAGE.answer.join(' ');
    for (const name of ['NDA', 'CDS', 'AFCAT', 'TES', 'Sainik', 'RMS', 'RIMC']) expect(lead).toContain(name);
  });

  it('says what is kept and who keeps it, before anyone types a number', () => {
    const lead = ATTEMPTS_PAGE.answer.join(' ');
    expect(lead).toMatch(/candidate’s name, a mobile number and city/i);
    expect(lead).toMatch(/CadetPrep/);
    expect(lead).not.toMatch(/nothing is sent|nothing leaves/i);
  });

  it('is the attempts calculator, by name', () => {
    expect(ATTEMPTS_PAGE.path).toBe('/attempts-calculator');
    expect(ATTEMPTS_PAGE.title).toMatch(/attempts calculator/i);
  });

  it('says what Expected means without claiming no notice exists: a new one can be out before its series moves', () => {
    const copy = ATTEMPTS_PAGE.how.join(' ');
    expect(copy).toContain('A sitting is marked expected when its dates follow the latest notice read here');
    expect(copy).not.toMatch(/no notice/i);
  });

  it('makes no claim the honest-claims policy forbids', () => {
    const copy = JSON.stringify(ATTEMPTS_PAGE);
    expect(copy).not.toMatch(/\bfree\b|\bAI\b|guarantee|assured|100 ?%|sure[- ]shot|exact(ly)? how many/i);
  });

  it('lists every notice and calendar the entries cite, once each, each at its own PDF', () => {
    const titles = new Set(ENTRIES.flatMap((e) => e.series.flatMap((s) => [s.notice.title, ...Object.values(s.schedule ?? {}).map((x) => x.source.title)])));
    expect(titles).toContain('UPSC Annual Calendar 2027');
    expect(noticesCited(ENTRIES).map((n) => n.title).sort()).toEqual([...titles].sort());
    expect(noticesCited(ENTRIES).filter((n) => n.url === 'https://www.upsc.gov.in/')).toEqual([]);
  });
});

describe('calculatorJsonLd', () => {
  const graph = calculatorJsonLd(ENTRIES)['@graph'];
  const node = (type: string) => graph.find((n) => n['@type'] === type) as Record<string, unknown>;
  const url = `${SITE_URL}${ATTEMPTS_PAGE.path}`;

  it('is a web application by the organisation', () => {
    const app = node('WebApplication');
    expect(app.name).toBe(ATTEMPTS_PAGE.title);
    expect(app.url).toBe(url);
    expect(app.publisher).toEqual({ '@id': `${SITE_URL}/#org` });
    expect(app).not.toHaveProperty('offers');
  });

  it('carries the FAQ exactly as the page shows it', () => {
    expect(node('FAQPage').mainEntity).toEqual(ATTEMPTS_PAGE.faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })));
  });

  it('has breadcrumbs from home to the page', () => {
    const items = node('BreadcrumbList').itemListElement as { position: number; item: string }[];
    expect(items.map((i) => [i.position, i.item])).toEqual([[1, SITE_URL], [2, url]]);
  });
});
