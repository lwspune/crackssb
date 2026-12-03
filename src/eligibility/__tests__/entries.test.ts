import { describe, it, expect } from 'vitest';
import { addDays, isIsoDate, yearsBefore } from '../dates.ts';
import { PYQ_VAULT } from '../entries.ts';
import { ENTRIES } from './fixture.ts';

/**
 * The entries and the notices they come from (D44). Each sitting's birth range is copied from its notice as
 * printed; these tests check every copy against the ages the notice prints beside it, so a mistyped digit fails.
 */
const OFFICIAL = /^https:\/\/(www\.upsc\.gov\.in|afcat\.edcil\.co\.in|careerairforce\.gov\.in|joinindianarmy\.nic\.in|cdnbbsr\.s3waas\.gov\.in)\//;

const series = ENTRIES.flatMap((e) => e.series.map((s) => ({ entry: e, s })));

describe('ENTRIES', () => {
  it('has the agreed first batch: three schools and the officer entries, each once', () => {
    expect(ENTRIES.map((e) => e.id)).toEqual([
      'aissee-6', 'aissee-9', 'rms-6', 'rms-9', 'rimc',
      'nda', 'tes', 'cds-ima', 'cds-ina', 'cds-afa', 'cds-ota', 'afcat-flying', 'afcat-ground',
    ]);
    expect(ENTRIES.filter((e) => e.group === 'school').map((e) => e.id)).toEqual(['aissee-6', 'aissee-9', 'rms-6', 'rms-9', 'rimc']);
  });

  it('cites an official notice for every series, with its date', () => {
    for (const { entry, s } of series) {
      expect(s.notice.url, `${entry.id} ${s.id}`).toMatch(OFFICIAL);
      expect(isIsoDate(s.notice.dated), `${entry.id} ${s.id}`).toBe(true);
      expect(s.notice.title.length).toBeGreaterThan(5);
    }
  });

  it('holds real dates in order: applications close before the exam, the exam before the course', () => {
    for (const { entry, s } of series) {
      const a = s.anchor;
      const at = `${entry.id} ${s.id}`;
      for (const d of [a.applyBy, a.starts, a.ageOn, a.born[0], a.born[1]]) expect(isIsoDate(d), `${at} ${d}`).toBe(true);
      if (a.applyFrom) expect(a.applyFrom < a.applyBy, at).toBe(true);
      // TES has no written exam: candidates are shortlisted on their marks.
      if (a.exam) {
        expect(a.applyBy < a.exam, at).toBe(true);
        expect(a.exam < a.starts, at).toBe(true);
      } else {
        expect(entry.id, at).toBe('tes');
      }
      expect(a.applyBy < a.starts, at).toBe(true);
      expect(a.born[0] < a.born[1]).toBe(true);
    }
  });

  it('copies every birth range as printed: the latest is ageOn less the lower age, the earliest the upper age or a day after', () => {
    for (const { entry, s } of series) {
      const { ageOn, born, ages } = s.anchor;
      const at = `${entry.id} ${s.id}`;
      expect(born[1], at).toBe(yearsBefore(ageOn, ages[0]));
      const oldest = yearsBefore(ageOn, ages[1]);
      expect([oldest, addDays(oldest, 1)], at).toContain(born[0]);
    }
  });

  it('matches the notices word for word where they print the range', () => {
    const born = (entry: string, id: string) => ENTRIES.find((e) => e.id === entry)!.series.find((s) => s.id === id)!.anchor.born;
    expect(born('nda', 'nda-1')).toEqual(['2008-07-01', '2011-07-01']);
    expect(born('nda', 'nda-2')).toEqual(['2008-01-01', '2011-01-01']);
    expect(born('tes', 'tes-jul')).toEqual(['2008-01-01', '2011-01-01']);
    expect(born('cds-ima', 'cds-1')).toEqual(['2004-01-01', '2009-01-01']);
    expect(born('cds-ina', 'cds-1')).toEqual(['2004-01-01', '2009-01-01']);
    expect(born('cds-afa', 'cds-1')).toEqual(['2004-01-01', '2008-01-01']);
    expect(born('cds-ota', 'cds-1')).toEqual(['2003-01-01', '2009-01-01']);
    expect(born('cds-ima', 'cds-2')).toEqual(['2003-07-01', '2008-07-01']);
    expect(born('cds-afa', 'cds-2')).toEqual(['2003-07-01', '2007-07-01']);
    expect(born('cds-ota', 'cds-2')).toEqual(['2002-07-01', '2008-07-01']);
    expect(born('afcat-flying', 'afcat-1')).toEqual(['2004-01-02', '2008-01-01']);
    expect(born('afcat-ground', 'afcat-1')).toEqual(['2002-01-02', '2008-01-01']);
    expect(born('afcat-flying', 'afcat-2')).toEqual(['2003-07-02', '2007-07-01']);
    expect(born('afcat-ground', 'afcat-2')).toEqual(['2001-07-02', '2007-07-01']);
    expect(born('rimc', 'rimc-dec')).toEqual(['2013-07-02', '2015-01-01']);
    expect(born('rms-6', 'rms')).toEqual(['2014-04-01', '2017-03-31']);
    expect(born('rms-9', 'rms')).toEqual(['2011-04-01', '2014-03-31']);
    expect(born('aissee-6', 'aissee')).toEqual(['2015-04-01', '2017-03-31']);
    expect(born('aissee-9', 'aissee')).toEqual(['2012-04-01', '2014-03-31']);
  });

  it('names each sitting the way its notice does', () => {
    const label = (entry: string, id: string, k: number) => ENTRIES.find((e) => e.id === entry)!.series.find((s) => s.id === id)!.label(k);
    expect(label('nda', 'nda-1', 0)).toBe('NDA (I) 2027');
    expect(label('cds-ima', 'cds-1', 0)).toBe('CDS (I) 2027');
    expect(label('cds-ima', 'cds-2', 1)).toBe('CDS (II) 2027');
    expect(label('nda', 'nda-2', 1)).toBe('NDA (II) 2027');
    expect(label('tes', 'tes-jul', 0)).toBe('TES-57');
    expect(label('tes', 'tes-jul', 1)).toBe('TES-59');
    expect(label('tes', 'tes-jan', 1)).toBe('TES-54');
    expect(label('afcat-flying', 'afcat-1', 0)).toBe('AFCAT 01/2027');
    expect(label('afcat-flying', 'afcat-1', 1)).toBe('AFCAT 01/2028');
    expect(label('afcat-flying', 'afcat-2', 0)).toBe('AFCAT 02/2026');
    expect(label('rimc', 'rimc-dec', 0)).toBe('RIMC entrance, Dec 2026');
    expect(label('aissee-6', 'aissee', 0)).toBe('AISSEE 2027');
    expect(label('rms-6', 'rms', 0)).toBe('RMS CET 2026');
  });

  it('takes AFCAT 01/2027 from its own notice: applications 12 Nov to 11 Dec 2026, exam 31 Jan 2027, course January 2028', () => {
    const s = ENTRIES.find((e) => e.id === 'afcat-flying')!.series.find((x) => x.id === 'afcat-1')!;
    expect(s.notified).toBe(true);
    expect(s.notice.url).toBe('https://careerairforce.gov.in/sites/default/files/2026-11/Notification-for-AFCAT-2027.pdf');
    expect(s.anchor).toMatchObject({ applyFrom: '2026-11-12', applyBy: '2026-12-11', exam: '2027-01-31', starts: '2028-01-01', ageOn: '2028-01-01' });
  });

  it('takes NDA (I) and CDS (I) 2027 from their own notices: applications 2 to 22 Dec 2026, exam 11 Apr 2027, courses from January 2028', () => {
    const s = (entry: string, id: string) => ENTRIES.find((e) => e.id === entry)!.series.find((x) => x.id === id)!;
    const nda = s('nda', 'nda-1');
    expect(nda.notified).toBe(true);
    expect(nda.notice).toMatchObject({ title: 'UPSC Examination Notice 3/2027-NDA-I', dated: '2026-12-02', url: 'https://www.upsc.gov.in/uploads/2026/09/Notif-NDANA-I-27-Engl-02122027.pdf' });
    expect(nda.anchor).toMatchObject({ applyFrom: '2026-12-02', applyBy: '2026-12-22', exam: '2027-04-11', starts: '2028-01-01', ageOn: '2028-01-01' });
    for (const id of ['cds-ima', 'cds-ina', 'cds-afa', 'cds-ota']) {
      const cds = s(id, 'cds-1');
      expect(cds.notice, id).toMatchObject({ title: 'UPSC Examination Notice 4/2027-CDS-I', dated: '2026-12-02', url: 'https://www.upsc.gov.in/uploads/2026/09/Notif-CDSE-I-27-Engl-02122027.pdf' });
      expect(cds.anchor, id).toMatchObject({ applyFrom: '2026-12-02', applyBy: '2026-12-22', exam: '2027-04-11', ageOn: '2028-01-01' });
    }
    // OTA's 127th course starts in April; its ages are counted on 1 January, as for the academies.
    expect(s('cds-ima', 'cds-1').anchor.starts).toBe('2028-01-01');
    expect(s('cds-ota', 'cds-1').anchor.starts).toBe('2028-04-01');
  });

  it('dates a sitting from UPSC’s annual calendar before its notice: never the anchor’s own, never its age range', () => {
    for (const { entry, s } of series) {
      for (const [label, when] of Object.entries(s.schedule ?? {})) {
        const at = `${entry.id} ${label}`;
        expect(label, at).not.toBe(s.label(0));
        const k = [1, 2, 3].find((n) => s.label(n) === label);
        expect(k, at).toBeDefined();
        expect(when.source.url, at).toMatch(OFFICIAL);
        if (when.applyFrom) expect(when.applyFrom < when.applyBy, at).toBe(true);
        if (when.exam) expect(when.applyBy < when.exam, at).toBe(true);
      }
    }
    const nda2 = ENTRIES.find((e) => e.id === 'nda')!.series.find((x) => x.id === 'nda-2')!;
    expect(nda2.schedule?.['NDA (II) 2027']).toMatchObject({ applyFrom: '2027-05-12', applyBy: '2027-06-01', exam: '2027-09-19' });
    expect(nda2.schedule?.['NDA (II) 2027']?.source).toMatchObject({ title: 'UPSC Annual Calendar 2027', url: 'https://www.upsc.gov.in/uploads/2026/06/Calendar-Year-2027-Engl-200526.pdf' });
    for (const id of ['cds-ima', 'cds-ina', 'cds-afa', 'cds-ota']) {
      const cds2 = ENTRIES.find((e) => e.id === id)!.series.find((x) => x.id === 'cds-2')!;
      expect(cds2.schedule?.['CDS (II) 2027'], id).toMatchObject({ applyFrom: '2027-05-12', applyBy: '2027-06-01', exam: '2027-09-19' });
    }
  });

  it('links each written exam to its page on PYQ Vault, mocks where PYQ Vault has them', () => {
    for (const e of ENTRIES) if (e.pyqVault) expect(e.pyqVault.path, e.id).toMatch(/^\/(mock\/exam|exams)\/[a-z0-9-]+$/);
    expect(ENTRIES.find((e) => e.id === 'nda')?.pyqVault?.path).toBe('/mock/exam/nda');
    expect(ENTRIES.find((e) => e.id === 'rimc')?.pyqVault?.path).toBe('/exams/rimc');
    expect(PYQ_VAULT).toBe('https://www.pyqvault.com');
  });

  it('makes no claim the honest-claims policy forbids', () => {
    const copy = JSON.stringify(ENTRIES);
    expect(copy).not.toMatch(/\bfree\b|\bAI\b|guarantee|assured|100 ?%|sure[- ]shot/i);
  });
});
