import { parsePhone } from '@/lib/phone.ts';
import { isIsoDate } from './dates.ts';
import type { IsoDate } from './dates.ts';
import type { Profile } from './engine.ts';

/**
 * A lead from the attempts calculator (D44, amended 2026-11-30): before results show, a mobile number and city,
 * with consent, and everything entered is kept. One check, run in the browser (fail fast), in the server action,
 * and mirrored by the database's constraints (0022). Pure.
 */

/** What the visitor ticks. Stored with each lead, word for word, so a change of wording is on record. */
export const CONSENT_TEXT =
  'I am 18 or over, or a parent or guardian of the candidate, and I agree to CadetPrep keeping these details and contacting me about preparation.';

export interface LeadInput extends Profile {
  readonly phone: string;
  readonly city: string;
  readonly consent: boolean;
}

/** A lead as the database row takes it (0022). */
export interface Lead {
  readonly phone: string;
  readonly city: string;
  readonly consentText: string;
  readonly dob: IsoDate;
  readonly gender: Profile['gender'];
  readonly marital: Profile['marital'];
  readonly stage: Profile['stage']['kind'];
  readonly cls: number | null;
  readonly collegeYear: number | null;
  readonly degreeLength: number | null;
  readonly stream: NonNullable<Profile['stream']> | null;
  readonly degree: NonNullable<Profile['degree']> | null;
}

export type LeadField = 'phone' | 'city' | 'consent' | 'dob' | 'profile';
export type ParsedLead = { readonly ok: true; readonly lead: Lead } | { readonly ok: false; readonly field: LeadField; readonly message: string };

/** Letters in any script, with the spaces and marks place names use; at least two letters, at most 60 characters. */
const CITY = /^[\p{L}\p{M}][\p{L}\p{M} .,'&()-]*$/u;

const fail = (field: LeadField, message: string): ParsedLead => ({ ok: false, field, message });

export function parseLead(input: LeadInput, today: IsoDate): ParsedLead {
  const phone = parsePhone(input.phone ?? '');
  if (!phone.ok || !phone.phone || !phone.phone.startsWith('+91')) return fail('phone', 'Enter a 10-digit Indian mobile number.');

  const city = (input.city ?? '').trim().replace(/\s+/g, ' ');
  if (city.length < 2 || city.length > 60 || !CITY.test(city) || (city.match(/\p{L}/gu) ?? []).length < 2) return fail('city', 'Enter your city.');

  if (input.consent !== true) return fail('consent', 'Tick the box to agree before you see your results.');

  if (!isIsoDate(input.dob ?? '') || input.dob >= today || input.dob < '1980-01-01') return fail('dob', 'Check the date of birth.');

  const bad = () => fail('profile', 'Check your answers.');
  if (input.gender !== 'male' && input.gender !== 'female') return bad();
  if (!['unmarried', 'married', 'widowed-divorced'].includes(input.marital)) return bad();
  if (input.stream !== undefined && !['pcm', 'pm', 'other'].includes(input.stream)) return bad();
  if (input.degree !== undefined && !['engineering', 'bsc-physics', 'other'].includes(input.degree)) return bad();

  const s = input.stage;
  let cls: number | null = null;
  let collegeYear: number | null = null;
  let degreeLength: number | null = null;
  switch (s?.kind) {
    case 'school':
      if (!Number.isInteger(s.cls) || s.cls < 4 || s.cls > 12) return bad();
      cls = s.cls;
      break;
    case 'college':
      if (![3, 4, 5].includes(s.of) || !Number.isInteger(s.year) || s.year < 1 || s.year > s.of) return bad();
      collegeYear = s.year;
      degreeLength = s.of;
      break;
    case 'passed12':
    case 'graduate':
      break;
    default:
      return bad();
  }

  return {
    ok: true,
    lead: {
      phone: phone.phone, city, consentText: CONSENT_TEXT,
      dob: input.dob, gender: input.gender, marital: input.marital, stage: s.kind, cls, collegeYear, degreeLength,
      stream: input.stream ?? null, degree: input.degree ?? null,
    },
  };
}
