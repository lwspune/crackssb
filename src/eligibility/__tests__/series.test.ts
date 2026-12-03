import { describe, it, expect } from 'vitest';
import raw from './fixtures/series.json';
import { ENTRY_RULES } from '../entries.ts';
import { parseSeries } from '../series-parse.ts';
import { buildEntries, rulesReadOn } from '../series.ts';

/** Rows from the database (0026) become the entries the engine and the pages use: checked at the boundary, built once. */
describe('parseSeries', () => {
  it('takes the rows as the database returns them', () => {
    const rows = parseSeries(raw);
    expect(rows).toHaveLength(22);
    expect(rows.find((r) => r.entry_id === 'nda' && r.series_id === 'nda-2')).toMatchObject({
      label_template: 'NDA (II) {n}', label_base: 2026, notice: { id: 'upsc-nda-ii-2026' },
      schedule: [{ label: 'NDA (II) 2027', apply_by: '2027-06-01', source: { title: 'UPSC Annual Calendar 2027' } }],
    });
  });

  it('refuses a row that is not a sitting, naming what is wrong', () => {
    const bad = structuredClone(raw) as Record<string, unknown>[];
    bad[0].apply_by = '2026-13-01';
    expect(() => parseSeries(bad)).toThrow(/apply_by/);
    expect(() => parseSeries({})).toThrow();
  });
});

describe('buildEntries', () => {
  const entries = buildEntries(parseSeries(raw));

  it('gives every entry the code knows its series, in the code’s order, each series in id order', () => {
    expect(entries.map((e) => e.id)).toEqual(ENTRY_RULES.map((e) => e.id));
    expect(entries.find((e) => e.id === 'cds-ota')!.series.map((s) => s.id)).toEqual(['cds-1', 'cds-2']);
  });

  it('names each sitting from its template: years step by one, TES courses by two', () => {
    const s = (entry: string, id: string) => entries.find((e) => e.id === entry)!.series.find((x) => x.id === id)!;
    expect([0, 1].map(s('nda', 'nda-1').label)).toEqual(['NDA (I) 2027', 'NDA (I) 2028']);
    expect([0, 1].map(s('tes', 'tes-jul').label)).toEqual(['TES-57', 'TES-59']);
    expect(s('afcat-flying', 'afcat-1').label(1)).toBe('AFCAT 01/2028');
  });

  it('carries the anchor, the notice, the calendar dates and the day the rules were read', () => {
    const nda2 = entries.find((e) => e.id === 'nda')!.series.find((x) => x.id === 'nda-2')!;
    expect(nda2.anchor).toMatchObject({ applyBy: '2026-06-11', exam: '2026-09-13', ages: [16.5, 19.5], born: ['2008-01-01', '2011-01-01'] });
    expect(nda2.notice).toEqual({ title: 'UPSC Examination Notice 10/2026-NDA-II', dated: '2026-05-20', url: 'https://www.upsc.gov.in/uploads/2026/06/Notif-NDA-II-2026-Engl-200526.pdf' });
    expect(nda2.schedule?.['NDA (II) 2027']).toMatchObject({ applyFrom: '2027-05-12', applyBy: '2027-06-01', exam: '2027-09-19' });
    expect(nda2.readOn).toBe('2026-11-30');
    expect(rulesReadOn(entries)).toBe('2026-12-03');
  });

  it('refuses rows that leave an entry without a sitting, or name one the code does not know', () => {
    const rows = parseSeries(raw);
    expect(() => buildEntries(rows.filter((r) => r.entry_id !== 'rimc'))).toThrow(/rimc/);
    expect(() => buildEntries([...rows, { ...rows[0], entry_id: 'navy-btech' }])).toThrow(/navy-btech/);
  });
});
