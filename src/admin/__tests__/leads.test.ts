import { describe, it, expect } from 'vitest';
import { ageOn, entryNames, leadsSince, stageLabel, searchLeads } from '../leads.ts';
import type { LeadRow } from '@/lib/admin/leads.ts';

/** The owner's list of leads from the attempts calculator (D44 amended): one line each, read at a glance. */
const row = (over: Partial<LeadRow>): LeadRow => ({
  id: '1', createdAt: '2026-11-30T10:00:00Z', name: 'Test Candidate', examInterest: 'nda', phone: '+919876543210', city: 'Pune', dob: '2010-01-15', gender: 'male',
  marital: 'unmarried', stage: 'school', cls: 11, collegeYear: null, degreeLength: null, stream: 'pcm', degree: null, entriesOpen: ['nda', 'tes'],
  ...over,
});

describe('stageLabel', () => {
  it('reads as the form asked it', () => {
    expect(stageLabel(row({}))).toBe('Class 11');
    expect(stageLabel(row({ stage: 'college', cls: null, collegeYear: 2, degreeLength: 4 }))).toBe('Degree, year 2 of 4');
    expect(stageLabel(row({ stage: 'passed12', cls: null }))).toBe('Class 12 passed');
    expect(stageLabel(row({ stage: 'graduate', cls: null }))).toBe('Graduate');
  });
});

describe('ageOn', () => {
  it('is whole years on the day, birthday counted', () => {
    expect(ageOn('2010-01-15', '2026-01-14')).toBe(15);
    expect(ageOn('2010-01-15', '2026-01-15')).toBe(16);
  });
});

describe('entryNames', () => {
  it('names the entries that came out open, and keeps an id it no longer knows', () => {
    expect(entryNames(['nda', 'aissee-6', 'gone'])).toEqual(['NDA', 'Sainik School, Class 6', 'gone']);
  });
});

describe('searchLeads', () => {
  it('finds by city or by the last digits of the number', () => {
    const rows = [row({ id: 'a', city: 'Pune' }), row({ id: 'b', city: 'Nagpur', phone: '+919123456789' })];
    expect(searchLeads(rows, 'nag').map((r) => r.id)).toEqual(['b']);
    expect(searchLeads(rows, '6789').map((r) => r.id)).toEqual(['b']);
    expect(searchLeads(rows, ' ').map((r) => r.id)).toEqual(['a', 'b']);
  });
});

describe('leadsSince', () => {
  it('counts leads made on or after a day', () => {
    const rows = [row({ createdAt: '2026-11-23T05:00:00Z' }), row({ createdAt: '2026-11-22T23:59:59Z' }), row({ createdAt: '2026-11-30T10:00:00Z' })];
    expect(leadsSince(rows, '2026-11-23')).toBe(2);
  });
});
