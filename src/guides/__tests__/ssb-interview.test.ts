import { describe, it, expect } from 'vitest';
import { SERIES } from '@/eligibility/__tests__/fixture.ts';
import { PUBLIC_PAGES } from '@/lib/auth/routing.ts';
import { SITE_URL } from '@/lib/site.ts';
import { INSTRUMENT_SPECS } from '@/scoring/thresholds.ts';
import { CATALOG, SSB_DAYS } from '@/ui/catalog.ts';
import { OLQ_GROUPS } from '@/ui/olq.ts';
import { SSB_GUIDE, guideJsonLd } from '../ssb-interview.ts';

/** The first public guide (D43): every figure from the code that runs the tests, every official fact sourced. */
describe('SSB_GUIDE', () => {
  it('is a public page, so it is in the sitemap', () => {
    expect(PUBLIC_PAGES).toContain(SSB_GUIDE.path);
  });

  it('walks the five days in order, with every test the catalogue knows, once', () => {
    expect(SSB_GUIDE.days.map((d) => d.day)).toEqual(SSB_DAYS.map((d) => d.day));
    const ids = SSB_GUIDE.days.flatMap((d) => d.tests.map((t) => t.id));
    expect([...ids].sort()).toEqual(CATALOG.map((e) => e.id).sort());
    for (const d of SSB_GUIDE.days) for (const t of d.tests) expect(t.does.length).toBeGreaterThan(10);
  });

  it('takes each timed test’s format from the runner’s own config', () => {
    const format = (id: string) => SSB_GUIDE.days.flatMap((d) => d.tests).find((t) => t.id === id)?.format;
    expect(format('ppdt')).toBe('30 s look · 1 min note · 4 min story');
    expect(format('tat')).toBe('12 pictures · 30 s look · 4 min story');
    expect(format('wat')).toBe('60 words · 15 s each');
    expect(format('srt')).toBe('60 situations · 30 min');
    expect(format('sdt')).toBe('5 paragraphs · 15 min');
    expect(format('lecturette')).toBe('3 min to prepare · 3 min to speak');
  });

  it('gives no OIR count or time: ours is a mock, and the notice publishes none', () => {
    const oir = SSB_GUIDE.days.flatMap((d) => d.tests).find((t) => t.id === 'oir');
    expect(oir?.format).not.toMatch(/\d/);
  });

  it('states the assessor’s standards from thresholds.ts', () => {
    const text = SSB_GUIDE.standards.join(' ');
    expect(text).toContain(`all ${INSTRUMENT_SPECS.tat.attemptTarget} stories`);
    expect(text).toContain(`${INSTRUMENT_SPECS.srt.attemptTarget} or more of the ${INSTRUMENT_SPECS.srt.items}`);
    expect(text).toContain(`${INSTRUMENT_SPECS.sdt.minWordsPerResponse} words`);
    expect(text).toContain(`all ${INSTRUMENT_SPECS.wat.items} words`);
  });

  it('lists the fifteen OLQs in their four groups', () => {
    expect(SSB_GUIDE.olqs.map((g) => g.factor)).toEqual(OLQ_GROUPS.map((g) => g.factor));
    expect(SSB_GUIDE.olqs.flatMap((g) => g.qualities)).toHaveLength(15);
    expect(SSB_GUIDE.olqs[0].qualities[0]).toBe('Effective Intelligence');
  });

  it('cites a listed source for every key fact', () => {
    const sources = new Set(SSB_GUIDE.sources.map((s) => s.id));
    for (const f of SSB_GUIDE.facts) expect(sources.has(f.source)).toBe(true);
    for (const s of SSB_GUIDE.sources) expect(s.url).toMatch(/^https:\/\//);
  });

  it('cites the NDA (II) notice at the address the attempts calculator uses, so a moved file is fixed once', () => {
    expect(SSB_GUIDE.sources.find((s) => s.id === 'upsc')?.url).toBe(SERIES.find((r) => r.series_id === 'nda-2')?.notice.url);
  });

  it('makes no claim the honest-claims policy forbids', () => {
    const copy = JSON.stringify(SSB_GUIDE);
    expect(copy).not.toMatch(/\bfree\b|\bAI\b|artificial intelligence|guarantee|assured|100 ?%|sure[- ]shot/i);
  });

  it('stays near 800 words, the length agreed for guides', () => {
    const words = JSON.stringify(SSB_GUIDE).replace(/"[a-z]+":/gi, ' ').split(/\s+/).filter((w) => /[a-z]/i.test(w)).length;
    expect(words).toBeGreaterThan(550);
    expect(words).toBeLessThan(1100);
  });
});

describe('guideJsonLd — the guide for search and AI engines', () => {
  const graph = guideJsonLd()['@graph'];
  const node = (type: string) => graph.find((n) => n['@type'] === type) as Record<string, unknown>;
  const url = `${SITE_URL}${SSB_GUIDE.path}`;

  it('is an article by the organisation, dated as reviewed', () => {
    const a = node('Article');
    expect(a.headline).toBe(SSB_GUIDE.title);
    expect(a.dateModified).toBe(SSB_GUIDE.reviewed);
    expect(a.author).toEqual({ '@id': `${SITE_URL}/#org` });
    expect(a.mainEntityOfPage).toBe(url);
  });

  it('carries the FAQ exactly as the page shows it', () => {
    const faq = node('FAQPage');
    expect(faq.mainEntity).toEqual(SSB_GUIDE.faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })));
  });

  it('has breadcrumbs from home to the guide', () => {
    const items = node('BreadcrumbList').itemListElement as { position: number; item: string }[];
    expect(items.map((i) => [i.position, i.item])).toEqual([[1, SITE_URL], [2, url]]);
  });
});
