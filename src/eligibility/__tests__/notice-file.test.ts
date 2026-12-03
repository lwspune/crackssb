import { describe, expect, it } from 'vitest';
import { checkNoticeFile, toNoticeFile } from '../notice-file.ts';
import type { FileSeries } from '../notice-file.ts';
import { SERIES } from './fixture.ts';

/**
 * What `npm run notices:set` checks before it sends anything (D50). The database refuses the same mistakes
 * (0026); this names them first, and lists what would change.
 */

const live = SERIES;
const row = (entry: string, series: string): FileSeries => {
  const s = toNoticeFile(live).series.find((x) => x.entry_id === entry && x.series_id === series);
  if (!s) throw new Error(`no ${entry}/${series}`);
  return s;
};

/** NDA (II) moved on to its 2027 notice: the sitting UPSC's calendar dated now has its own notice. */
const nda2027: FileSeries = {
  ...row('nda', 'nda-2'),
  notice_id: 'upsc-nda-ii-2027', label_base: 2027,
  apply_from: '2027-05-12', apply_by: '2027-06-01', exam: '2027-09-19', starts: '2028-07-01', age_on: '2028-07-01',
  born_from: '2009-01-01', born_to: '2012-01-01', read_on: '2027-05-12',
};
const notice2027 = { id: 'upsc-nda-ii-2027', title: 'UPSC Examination Notice 9/2027-NDA-II', dated: '2027-05-12', url: 'https://www.upsc.gov.in/uploads/2027/05/x.pdf' };

describe('toNoticeFile', () => {
  it('writes the live rows as a file that checks clean and changes nothing', () => {
    const file = toNoticeFile(live);
    expect(file.series).toHaveLength(live.length);
    expect(file.schedule_set).toHaveLength(live.reduce((n, r) => n + r.schedule.length, 0));
    const r = checkNoticeFile(JSON.parse(JSON.stringify(file)), live);
    expect(r).toEqual({ ok: true, file: expect.anything(), changes: [] });
  });
});

describe('checkNoticeFile', () => {
  it('lists each field a new notice changes, old to new', () => {
    const r = checkNoticeFile({ notices: [notice2027], series: [nda2027], schedule_drop: [{ entry_id: 'nda', series_id: 'nda-2', label: 'NDA (II) 2027' }] }, live);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.changes).toContain('notice upsc-nda-ii-2027: new');
    expect(r.changes).toContain('nda/nda-2 apply_by: 2026-06-11 -> 2027-06-01');
    expect(r.changes).toContain('nda/nda-2 label_base: 2026 -> 2027');
    expect(r.changes).toContain('nda/nda-2 schedule NDA (II) 2027: dropped');
  });

  it('refuses a moved anchor that leaves a calendar date on its own sitting, until it is dropped', () => {
    const r = checkNoticeFile({ notices: [notice2027], series: [nda2027] }, live);
    expect(r).toEqual({ ok: false, problems: [expect.stringMatching(/nda\/nda-2 schedule NDA \(II\) 2027: not one of the next three sittings/)] });
  });

  it('refuses birth dates that do not follow the ages, and says what they should be', () => {
    const r = checkNoticeFile({ series: [{ ...row('nda', 'nda-1'), born_to: '2011-07-02' }] }, live);
    expect(r).toEqual({ ok: false, problems: ['nda/nda-1 born_to: 2011-07-02, but 16.5 years before 2028-01-01 is 2011-07-01'] });
    const old = checkNoticeFile({ series: [{ ...row('nda', 'nda-1'), born_from: '2008-06-30' }] }, live);
    expect(old.ok ? [] : old.problems).toEqual(['nda/nda-1 born_from: 2008-06-30, but 19.5 years before 2028-01-01 is 2008-07-01 (or the day after)']);
  });

  it('accepts a born_from one day after the oldest age, as some notices print it', () => {
    expect(checkNoticeFile({ series: [{ ...row('nda', 'nda-1'), born_from: '2008-07-02' }] }, live).ok).toBe(true);
  });

  it('refuses dates out of order', () => {
    const r = checkNoticeFile({ series: [{ ...row('nda', 'nda-1'), exam: '2026-12-01' }] }, live);
    expect(r.ok ? [] : r.problems).toEqual(['nda/nda-1: apply by 2026-12-22, exam 2026-12-01 and course 2028-01-01 must come in that order']);
  });

  it('refuses an entry the code does not know, a notice nobody has, and a notice not on an official site', () => {
    expect(checkNoticeFile({ series: [{ ...row('nda', 'nda-1'), entry_id: 'navy-x' }] }, live)).toEqual({ ok: false, problems: ['navy-x/nda-1: no entry navy-x in the code (src/eligibility/entries.ts)'] });
    expect(checkNoticeFile({ series: [{ ...row('nda', 'nda-1'), notice_id: 'upsc-nope' }] }, live)).toEqual({ ok: false, problems: ['nda/nda-1: no notice upsc-nope, here or live'] });
    const r = checkNoticeFile({ notices: [{ ...notice2027, url: 'https://example.com/x.pdf' }] }, live);
    expect(r.ok ? [] : r.problems).toEqual([expect.stringMatching(/^notice upsc-nda-ii-2027: .*official/)]);
  });

  it('refuses a calendar date on a series that does not exist', () => {
    const r = checkNoticeFile({ schedule_set: [{ entry_id: 'nda', series_id: 'nda-9', label: 'NDA (II) 2027', source_id: 'upsc-calendar-2027', apply_from: null, apply_by: '2027-06-01', exam: null }] }, live);
    expect(r).toEqual({ ok: false, problems: ['nda/nda-9 schedule NDA (II) 2027: no such series, here or live'] });
  });

  it('names the field when the file is the wrong shape', () => {
    const r = checkNoticeFile({ series: [{ ...row('nda', 'nda-1'), apply_by: '22-12-2026' }] }, live);
    expect(r.ok ? [] : r.problems).toEqual([expect.stringMatching(/^series\.0\.apply_by: /)]);
    expect(checkNoticeFile({}, live)).toEqual({ ok: false, problems: ['the file changes nothing: give notices, series, schedule_set or schedule_drop'] });
  });
});
