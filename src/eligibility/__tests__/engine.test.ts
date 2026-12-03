import { describe, it, expect } from 'vitest';
import { checkEligibility, sittingsAhead } from '../engine.ts';
import type { Profile } from '../engine.ts';
import { ENTRIES } from './fixture.ts';

/**
 * Which entries a person can sit, and how many times (D44). Ages are checked by the birth dates each notice prints,
 * education at the date applications close, and every later sitting is the notice moved on by whole years.
 */
const base: Profile = { dob: '2010-01-15', gender: 'male', marital: 'unmarried', stage: { kind: 'school', cls: 11 }, stream: 'pcm' };

function result(p: Partial<Profile>, today: string, id: string) {
  const r = checkEligibility({ ...base, ...p }, today, ENTRIES).find((e) => e.entry.id === id);
  if (!r) throw new Error(`no entry ${id}`);
  return r;
}
const labels = (p: Partial<Profile>, today: string, id: string) => result(p, today, id).sittings.map((s) => s.label);

describe('the birth range: exact to the day, as UPSC prints it', () => {
  const in12 = { stage: { kind: 'school', cls: 12 } } as const;
  const past12 = { stage: { kind: 'passed12' } } as const;

  it('NDA (I) 2027: born 1 Jul 2008 to 1 Jul 2011, both days in', () => {
    const today = '2026-12-03';
    expect(labels({ ...in12, dob: '2008-06-30' }, today, 'nda')).not.toContain('NDA (I) 2027');
    expect(labels({ ...in12, dob: '2008-07-01' }, today, 'nda')).toContain('NDA (I) 2027');
    expect(labels({ ...in12, dob: '2011-07-01' }, today, 'nda')).toContain('NDA (I) 2027');
    expect(labels({ ...in12, dob: '2011-07-02' }, today, 'nda')).not.toContain('NDA (I) 2027');
  });

  it('NDA (II) 2026: born 1 Jan 2008 to 1 Jan 2011, both days in', () => {
    const today = '2026-06-01';
    expect(labels({ ...in12, dob: '2007-12-31' }, today, 'nda')).not.toContain('NDA (II) 2026');
    expect(labels({ ...in12, dob: '2008-01-01' }, today, 'nda')).toContain('NDA (II) 2026');
    expect(labels({ ...in12, dob: '2011-01-01' }, today, 'nda')).toContain('NDA (II) 2026');
    expect(labels({ ...in12, dob: '2011-01-02' }, today, 'nda')).not.toContain('NDA (II) 2026');
  });

  it('a later sitting is its own notice a year on: NDA (I) 2028 takes 1 Jul 2009 to 1 Jul 2012', () => {
    const today = '2026-12-03';
    expect(labels({ ...past12, dob: '2009-06-30' }, today, 'nda')).not.toContain('NDA (I) 2028');
    expect(labels({ ...past12, dob: '2009-07-01' }, today, 'nda')).toContain('NDA (I) 2028');
  });
});

describe('sittings left', () => {
  it('lists every NDA sitting ahead in order: in Class 11 now, born 15 Jan 2010, three', () => {
    // NDA (I) 2027 closes in Dec 2026, while still in Class 11: not yet. NDA (I) 2029 wants born on or after 1 Jul 2010.
    expect(labels({}, '2026-11-30', 'nda')).toEqual(['NDA (II) 2027', 'NDA (I) 2028', 'NDA (II) 2028']);
  });

  it('backs the FAQ: age alone allows six NDA sittings, seven on a boundary birthday', () => {
    const past12 = { stage: { kind: 'passed12' } } as const;
    expect(labels({ ...past12, dob: '2011-03-15' }, '2026-12-03', 'nda')).toHaveLength(6);
    expect(labels({ ...past12, dob: '2011-07-01' }, '2026-12-03', 'nda')).toHaveLength(7);
  });

  it('backs the FAQ: in Class 11 at the usual age, three or four', () => {
    expect(labels({ dob: '2010-01-15' }, '2026-11-30', 'nda')).toHaveLength(3);
    expect(labels({ dob: '2010-07-15' }, '2026-11-30', 'nda')).toHaveLength(4);
  });

  it('counts Class 12 itself: appearing candidates may apply', () => {
    expect(labels({ stage: { kind: 'school', cls: 12 }, dob: '2009-03-01' }, '2026-11-30', 'nda')[0]).toBe('NDA (I) 2027');
  });

  it('drops a sitting once its applications have closed', () => {
    expect(labels({ stage: { kind: 'school', cls: 12 }, dob: '2009-03-01' }, '2026-06-12', 'nda')).not.toContain('NDA (II) 2026');
    expect(labels({ stage: { kind: 'school', cls: 12 }, dob: '2009-03-01' }, '2026-06-11', 'nda')).toContain('NDA (II) 2026');
  });

  it('looks years ahead for a young child, every sitting marked projected', () => {
    const r = result({ dob: '2016-06-01', stage: { kind: 'school', cls: 5 }, stream: undefined }, '2026-11-30', 'nda');
    expect(r.sittings.length).toBeGreaterThanOrEqual(3);
    expect(r.sittings.every((s) => s.projected)).toBe(true);
    expect(r.sittings[0].label).toBe('NDA (II) 2033');
  });
});

describe('a sitting whose notice is out', () => {
  it('is open while applications are, with the dates from the notice', () => {
    const r = result({ dob: '2016-05-10', stage: { kind: 'school', cls: 5 }, stream: undefined }, '2026-11-30', 'aissee-6');
    expect(r.sittings[0]).toMatchObject({ label: 'AISSEE 2027', applyBy: '2026-12-02', exam: '2027-01-25', projected: false });
    expect(r.open?.label).toBe('AISSEE 2027');
  });

  it('is not open before applications start', () => {
    expect(result({ dob: '2016-05-10', stage: { kind: 'school', cls: 5 }, stream: undefined }, '2026-11-02', 'aissee-6').open).toBeNull();
  });
});

describe('the schools', () => {
  const child = (dob: string, cls: number): Partial<Profile> => ({ dob, stage: { kind: 'school', cls }, stream: undefined });

  it('RIMC December 2026: 12½ to 14 on 1 Jul 2027, in Class 7', () => {
    const today = '2026-09-01';
    expect(labels(child('2014-01-01', 7), today, 'rimc')).toContain('RIMC entrance, Dec 2026');
    expect(labels(child('2013-07-01', 7), today, 'rimc')).not.toContain('RIMC entrance, Dec 2026');
    expect(labels(child('2015-01-02', 7), today, 'rimc')).not.toContain('RIMC entrance, Dec 2026');
    expect(labels(child('2014-01-01', 6), today, 'rimc')).not.toContain('RIMC entrance, Dec 2026');
  });

  it('RMS Class 9 takes children past Class 8 born 1 Apr 2011 to 31 Mar 2014; a year on, the range moves a year', () => {
    const today = '2026-10-01';
    // The notice asks for Class 8 passed, not for Class 8 now: the next year's CET is open to the same child.
    expect(labels(child('2012-05-05', 8), today, 'rms-9')).toEqual(['RMS CET 2026', 'RMS CET 2027']);
    expect(labels(child('2011-03-31', 8), today, 'rms-9')).toEqual([]);
    expect(labels(child('2012-05-05', 7), today, 'rms-9')).toEqual(['RMS CET 2027']);
  });

  it('girls may sit; the note says seats are limited', () => {
    const r = result({ ...child('2016-05-10', 5), gender: 'female' }, '2026-11-30', 'aissee-6');
    expect(r.sittings.length).toBeGreaterThan(0);
    expect(r.notes.join(' ')).toMatch(/seats for girls/i);
  });
});

describe('marital status not asked (D46)', () => {
  it('counts as unmarried: a child is not asked it, and the officer entries years ahead still show', () => {
    const r = result({ dob: '2015-01-01', stage: { kind: 'school', cls: 7 }, stream: undefined, marital: undefined }, '2026-11-30', 'nda');
    expect(r.sittings.length).toBeGreaterThan(0);
  });
});

describe('why an entry is closed', () => {
  it('married: NDA is for unmarried candidates', () => {
    const r = result({ marital: 'married' }, '2026-11-30', 'nda');
    expect(r.sittings).toEqual([]);
    expect(r.reason).toMatch(/unmarried/i);
  });

  it('women: TES and the IMA are for men; NDA and OTA take women', () => {
    expect(result({ gender: 'female' }, '2026-11-30', 'tes').reason).toMatch(/men only/i);
    expect(result({ gender: 'female' }, '2026-11-30', 'nda').sittings.length).toBeGreaterThan(0);
    const grad = { gender: 'female', dob: '2004-05-05', stage: { kind: 'graduate' }, degree: 'other' } as const;
    expect(result(grad, '2026-11-30', 'cds-ima').reason).toMatch(/men only/i);
    expect(result(grad, '2026-11-30', 'cds-ota').sittings.length).toBeGreaterThan(0);
  });

  it('an issueless widow or divorcee may join OTA; a man in that case may not', () => {
    const grad = { dob: '2004-05-05', stage: { kind: 'graduate' }, degree: 'other', marital: 'widowed-divorced' } as const;
    expect(result({ ...grad, gender: 'female' }, '2026-11-30', 'cds-ota').sittings.length).toBeGreaterThan(0);
    expect(result({ ...grad, gender: 'male' }, '2026-11-30', 'cds-ota').reason).toMatch(/unmarried/i);
  });

  it('subjects: TES needs Physics, Chemistry and Maths; NDA without them is the Army wing only', () => {
    expect(result({ stream: 'other' }, '2026-11-30', 'tes').reason).toMatch(/physics, chemistry and maths/i);
    const nda = result({ stream: 'other' }, '2026-11-30', 'nda');
    expect(nda.sittings.length).toBeGreaterThan(0);
    expect(nda.notes.join(' ')).toMatch(/army wing only/i);
  });

  it('subjects not chosen yet: the requirement is a note, not a refusal', () => {
    const r = result({ dob: '2012-02-02', stage: { kind: 'school', cls: 9 }, stream: undefined }, '2026-11-30', 'tes');
    expect(r.sittings.length).toBeGreaterThan(0);
    expect(r.notes.join(' ')).toMatch(/physics, chemistry and maths/i);
  });

  it('age: too old for every sitting ahead', () => {
    const r = result({ dob: '2006-01-01', stage: { kind: 'passed12' } }, '2026-11-30', 'nda');
    expect(r.sittings).toEqual([]);
    expect(r.reason).toMatch(/age/i);
  });

  it('education: the right age now, but no degree by the time it would count', () => {
    const r = result({ dob: '2006-08-08', stage: { kind: 'passed12' } }, '2026-11-30', 'cds-ima');
    expect(r.sittings).toEqual([]);
    expect(r.reason).toMatch(/degree/i);
  });
});

describe('graduate entries', () => {
  it('CDS takes the final year: a third-year student born 5 May 2004 has CDS (I) 2027 for the IMA', () => {
    const r = result({ dob: '2004-05-05', stage: { kind: 'college', year: 3, of: 3 }, degree: 'other' }, '2026-11-30', 'cds-ima');
    expect(r.sittings[0].label).toBe('CDS (I) 2027');
  });

  it('a second-year student waits for the final year, which starts in July: CDS (II) 2027 closes in June, too soon', () => {
    const r = result({ dob: '2005-05-05', stage: { kind: 'college', year: 2, of: 3 }, degree: 'other' }, '2026-11-30', 'cds-ima');
    expect(r.sittings[0].label).toBe('CDS (I) 2028');
  });

  it('the INA needs engineering or B.Sc. with Physics', () => {
    const grad = { dob: '2004-05-05', stage: { kind: 'graduate' } } as const;
    expect(result({ ...grad, degree: 'other' }, '2026-11-30', 'cds-ina').reason).toMatch(/engineering/i);
    expect(result({ ...grad, degree: 'bsc-physics' }, '2026-11-30', 'cds-ina').sittings.length).toBeGreaterThan(0);
  });

  it('AFCAT flying needs Physics and Maths in Class 12', () => {
    const grad = { dob: '2004-05-05', stage: { kind: 'graduate' }, degree: 'other' } as const;
    expect(result({ ...grad, stream: 'other' }, '2026-11-30', 'afcat-flying').reason).toMatch(/physics and maths/i);
    expect(result({ ...grad, stream: 'pm' }, '2026-11-30', 'afcat-flying').sittings.length).toBeGreaterThan(0);
  });

  it('a school student sees CDS years ahead, on the stated assumption of a three-year degree', () => {
    const r = result({ dob: '2010-01-15' }, '2026-11-30', 'cds-ota');
    expect(r.sittings.length).toBeGreaterThan(0);
    expect(r.notes.join(' ')).toMatch(/three-year degree/i);
  });
});

describe('the result', () => {
  it('keeps the order of ENTRIES and never throws on a date outside every range', () => {
    const all = checkEligibility({ ...base, dob: '1990-01-01' }, '2026-11-30', ENTRIES);
    expect(all.map((r) => r.entry.id)[0]).toBe('aissee-6');
    expect(all.every((r) => r.sittings.length === 0 && r.reason)).toBe(true);
  });
});

describe('sittingsAhead', () => {
  const series = (entry: string, id: string) => ENTRIES.find((e) => e.id === entry)!.series.find((x) => x.id === id)!;

  it('starts from sittings still open to apply, every one marked not closed', () => {
    const rows = sittingsAhead(series('aissee-6', 'aissee'), '2026-12-03');
    expect(rows[0].label).toBe('AISSEE 2028');
    expect(rows.every((r) => !r.closed)).toBe(true);
  });

  it('asked for closed ones too, keeps a sitting whose applications have closed until its exam, marked closed', () => {
    const aissee = series('aissee-6', 'aissee');
    expect(sittingsAhead(aissee, '2026-12-03', undefined, { closed: true }).slice(0, 2).map((r) => [r.label, r.closed])).toEqual([['AISSEE 2027', true], ['AISSEE 2028', false]]);
    expect(sittingsAhead(aissee, '2027-01-25', undefined, { closed: true })[0].label).toBe('AISSEE 2027');
    expect(sittingsAhead(aissee, '2027-01-26', undefined, { closed: true })[0].label).toBe('AISSEE 2028');
  });

  it('takes a sitting’s dates from the calendar that schedules it, still expected: its age range is the notice’s a year on', () => {
    const [ii27, ii28] = sittingsAhead(series('nda', 'nda-2'), '2026-12-03');
    expect(ii27).toMatchObject({ label: 'NDA (II) 2027', applyFrom: '2027-05-12', applyBy: '2027-06-01', exam: '2027-09-19', projected: true, born: ['2009-01-01', '2012-01-01'] });
    expect(ii27.datedBy?.title).toBe('UPSC Annual Calendar 2027');
    expect(ii28).toMatchObject({ label: 'NDA (II) 2028', applyBy: '2028-06-11', exam: '2028-09-13' });
    expect(ii28.datedBy).toBeUndefined();
  });

  it('keeps a closed sitting with no written exam until its course starts', () => {
    const tes = series('tes', 'tes-jul');
    expect(sittingsAhead(tes, '2026-12-03', undefined, { closed: true })[0]).toMatchObject({ label: 'TES-57', closed: true });
    expect(sittingsAhead(tes, '2027-07-02', undefined, { closed: true })[0].label).toBe('TES-59');
  });
});
