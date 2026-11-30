import { describe, it, expect } from 'vitest';
import { academicYear, addDays, addMonths, isIsoDate, monthYear, yearsBefore } from '../dates.ts';

/** Calendar dates as strings: no Date, no time zone, so a boundary day cannot slip (the lwspune calculator's bug). */
describe('addMonths', () => {
  it('moves a date by whole months', () => {
    expect(addMonths('2007-07-01', 12)).toBe('2008-07-01');
    expect(addMonths('2008-01-01', 6)).toBe('2008-07-01');
    expect(addMonths('2008-07-01', -6)).toBe('2008-01-01');
    expect(addMonths('2026-12-30', 1)).toBe('2027-01-30');
  });

  it('keeps to the last day of a shorter month', () => {
    expect(addMonths('2017-03-31', 6)).toBe('2017-09-30');
    expect(addMonths('2016-02-29', 12)).toBe('2017-02-28');
    expect(addMonths('2015-02-28', 12)).toBe('2016-02-28');
  });
});

describe('addDays', () => {
  it('crosses month and year ends', () => {
    expect(addDays('2013-07-01', 1)).toBe('2013-07-02');
    expect(addDays('2014-03-31', 1)).toBe('2014-04-01');
    expect(addDays('2012-02-28', 1)).toBe('2012-02-29');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
});

describe('yearsBefore', () => {
  it('is the same calendar day so many years earlier, half years included', () => {
    expect(yearsBefore('2027-07-01', 16.5)).toBe('2011-01-01');
    expect(yearsBefore('2027-01-01', 19.5)).toBe('2007-07-01');
    expect(yearsBefore('2027-03-31', 10)).toBe('2017-03-31');
  });
});

describe('academicYear', () => {
  it('starts on 1 April, as Indian school years do', () => {
    expect(academicYear('2026-11-30')).toBe(2026);
    expect(academicYear('2027-03-31')).toBe(2026);
    expect(academicYear('2027-04-01')).toBe(2027);
  });
});

describe('isIsoDate', () => {
  it('takes real calendar dates only', () => {
    expect(isIsoDate('2010-07-01')).toBe(true);
    expect(isIsoDate('2012-02-29')).toBe(true);
    for (const bad of ['2011-02-29', '2010-13-01', '2010-7-1', '', '2010-07-01T00:00', 'abcd-ef-gh']) expect(isIsoDate(bad), bad).toBe(false);
  });
});

describe('monthYear', () => {
  it('reads as a person writes it', () => {
    expect(monthYear('2027-07-01')).toBe('Jul 2027');
  });
});
