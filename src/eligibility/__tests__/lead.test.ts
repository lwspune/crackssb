import { describe, it, expect } from 'vitest';
import { CONSENT_TEXT, parseLead } from '../lead.ts';
import type { LeadInput } from '../lead.ts';

/**
 * A lead from the attempts calculator (D44 amended): a mobile number and city are required before results show,
 * with consent, and everything entered is kept. Checked here, in the browser and in the server action, and again
 * by the database (0022).
 */
const TODAY = '2026-11-30';
const good: LeadInput = {
  phone: '98765 43210', city: 'Pune', consent: true,
  dob: '2010-01-15', gender: 'male', marital: 'unmarried', stage: { kind: 'school', cls: 11 }, stream: 'pcm',
};
const parse = (p: Partial<LeadInput>) => parseLead({ ...good, ...p }, TODAY);

describe('parseLead', () => {
  it('takes an Indian mobile in any common form and stores it as +91', () => {
    for (const phone of ['9876543210', '98765 43210', '+91 98765 43210', '09876543210', '919876543210']) {
      const r = parse({ phone });
      expect(r.ok && r.lead.phone, phone).toBe('+919876543210');
    }
  });

  it('refuses a missing or wrong mobile, naming the field', () => {
    for (const phone of ['', '12345', '5876543210', '98765432101', '+44 20 7946 0958']) {
      const r = parse({ phone });
      expect(r.ok, phone).toBe(false);
      if (!r.ok) expect(r.field).toBe('phone');
    }
  });

  it('takes a city of 2 to 60 letters, trimmed, in any script', () => {
    expect(parse({ city: '  Navi Mumbai ' })).toMatchObject({ ok: true, lead: { city: 'Navi Mumbai' } });
    expect(parse({ city: 'पुणे' }).ok).toBe(true);
    expect(parse({ city: "Port Blair, A&N" }).ok).toBe(true);
    for (const city of ['', ' ', 'P', 'x'.repeat(61), '12345', 'https://spam.example', '<b>Pune</b>']) {
      const r = parse({ city });
      expect(r.ok, city).toBe(false);
      if (!r.ok) expect(r.field).toBe('city');
    }
  });

  it('needs consent', () => {
    const r = parse({ consent: false });
    expect(r).toMatchObject({ ok: false, field: 'consent' });
  });

  it('keeps everything entered, and the consent as it was worded', () => {
    const r = parse({ stage: { kind: 'college', year: 2, of: 4 }, degree: 'engineering', stream: 'pcm' });
    expect(r.ok && r.lead).toEqual({
      phone: '+919876543210', city: 'Pune', consentText: CONSENT_TEXT,
      dob: '2010-01-15', gender: 'male', marital: 'unmarried', stage: 'college', collegeYear: 2, degreeLength: 4,
      cls: null, stream: 'pcm', degree: 'engineering',
    });
    expect(CONSENT_TEXT).toMatch(/18 or over, or a parent or guardian/i);
    expect(CONSENT_TEXT).toMatch(/CadetPrep/);
  });

  it('refuses a date of birth that cannot be right', () => {
    for (const dob of ['', '2026-11-30', '2030-01-01', '1979-12-31', '2011-02-29']) {
      expect(parse({ dob }), dob).toMatchObject({ ok: false, field: 'dob' });
    }
  });

  it('refuses answers the form cannot give', () => {
    expect(parse({ gender: 'x' as never }).ok).toBe(false);
    expect(parse({ stage: { kind: 'school', cls: 3 } }).ok).toBe(false);
    expect(parse({ stage: { kind: 'college', year: 4, of: 3 } }).ok).toBe(false);
    expect(parse({ stream: 'bio' as never }).ok).toBe(false);
    expect(parse({ marital: 'single' as never }).ok).toBe(false);
  });
});
