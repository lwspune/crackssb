import { parsePhone } from '@/lib/phone.ts';
import { isIsoDate } from './dates.ts';
import type { IsoDate } from './dates.ts';
import type { Profile, Stage } from './engine.ts';

/**
 * A lead from the attempts calculator (D45, D46): before results show, the candidate's name, a mobile number and
 * city, with consent; everything entered is kept, with the exam aimed for if one was chosen. One check, run in the
 * browser (fail fast), in the server action, and mirrored by the database's constraints (0022, 0024). Pure.
 */

/** What the visitor ticks. Stored with each lead, word for word, so a change of wording is on record. */
export const CONSENT_TEXT =
  'I am 18 or over, or a parent or guardian of the candidate, and I agree to CadetPrep keeping these details and contacting me about preparation.';

/** The exam families a visitor may say they are aiming for (D46): CDS is its four academies, AFCAT its two branches. */
export const EXAM_FAMILIES = [
  { id: 'aissee', label: 'Sainik School (AISSEE)' },
  { id: 'rms', label: 'Rashtriya Military School (RMS CET)' },
  { id: 'rimc', label: 'RIMC' },
  { id: 'nda', label: 'NDA' },
  { id: 'tes', label: 'Army TES' },
  { id: 'cds', label: 'CDS' },
  { id: 'afcat', label: 'AFCAT' },
] as const;
export type ExamFamily = (typeof EXAM_FAMILIES)[number]['id'];

const FAMILY_IDS: readonly string[] = EXAM_FAMILIES.map((f) => f.id);
/** Officer entries: each asks for an unmarried candidate. */
const OFFICER: readonly ExamFamily[] = ['nda', 'tes', 'cds', 'afcat'];

/** The family an entry id belongs to (the ids in entries.ts start with it). */
export function familyOf(entryId: string): ExamFamily {
  return entryId.split('-')[0] as ExamFamily;
}

/** Marital status is asked from Class 11, and at any class when an officer entry is the aim (D46). */
export function needsMarital(stage: Stage, exam: ExamFamily | undefined): boolean {
  return !(stage.kind === 'school' && stage.cls < 11) || (exam !== undefined && OFFICER.includes(exam));
}

export interface LeadInput extends Profile {
  readonly name: string;
  readonly exam?: ExamFamily;
  readonly phone: string;
  readonly city: string;
  readonly consent: boolean;
}

/** A lead as the database row takes it (0022, 0024). */
export interface Lead {
  readonly name: string;
  readonly exam: ExamFamily | null;
  readonly phone: string;
  readonly city: string;
  readonly consentText: string;
  readonly dob: IsoDate;
  readonly gender: Profile['gender'];
  /** Null when it was not asked: a child under Class 11 aiming at no officer entry. */
  readonly marital: NonNullable<Profile['marital']> | null;
  readonly stage: Profile['stage']['kind'];
  readonly cls: number | null;
  readonly collegeYear: number | null;
  readonly degreeLength: number | null;
  readonly stream: NonNullable<Profile['stream']> | null;
  readonly degree: NonNullable<Profile['degree']> | null;
}

export type LeadField = 'name' | 'phone' | 'city' | 'consent' | 'dob' | 'marital' | 'profile';
export type ParsedLead = { readonly ok: true; readonly lead: Lead } | { readonly ok: false; readonly field: LeadField; readonly message: string };

/** Letters in any script, with the spaces and marks place names use; at most 60 characters. */
const CITY = /^[\p{L}\p{M}][\p{L}\p{M} .,'&()-]*$/u;
/** A person's name: letters in any script, spaces, dots, apostrophes and hyphens; at most 80 characters. */
const NAME = /^[\p{L}\p{M}][\p{L}\p{M} .'’-]*$/u;
const letters = (v: string) => (v.match(/\p{L}/gu) ?? []).length;
const tidy = (v: string | undefined) => (v ?? '').trim().replace(/\s+/g, ' ');

const fail = (field: LeadField, message: string): ParsedLead => ({ ok: false, field, message });

/** Checks in the order the form asks, so the first problem named is the first one on the page. */
export function parseLead(input: LeadInput, today: IsoDate): ParsedLead {
  if (!isIsoDate(input.dob ?? '') || input.dob >= today || input.dob < '1980-01-01') return fail('dob', 'Check the date of birth.');

  const bad = () => fail('profile', 'Check your answers.');
  if (input.gender !== 'male' && input.gender !== 'female') return bad();
  if (input.exam !== undefined && !FAMILY_IDS.includes(input.exam)) return bad();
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

  let marital: Lead['marital'] = null;
  if (needsMarital(s, input.exam)) {
    if (!input.marital || !['unmarried', 'married', 'widowed-divorced'].includes(input.marital)) return fail('marital', 'Choose a marital status.');
    marital = input.marital;
  }

  const name = tidy(input.name);
  if (name.length < 2 || name.length > 80 || !NAME.test(name) || letters(name) < 2) return fail('name', 'Enter the candidate’s name.');

  const phone = parsePhone(input.phone ?? '');
  if (!phone.ok || !phone.phone || !phone.phone.startsWith('+91')) return fail('phone', 'Enter a 10-digit Indian mobile number.');

  const city = tidy(input.city);
  if (city.length < 2 || city.length > 60 || !CITY.test(city) || letters(city) < 2) return fail('city', 'Enter your city.');

  if (input.consent !== true) return fail('consent', 'Tick the box to agree before you see your results.');

  return {
    ok: true,
    lead: {
      name, exam: input.exam ?? null, phone: phone.phone, city, consentText: CONSENT_TEXT,
      dob: input.dob, gender: input.gender, marital, stage: s.kind, cls, collegeYear, degreeLength,
      stream: input.stream ?? null, degree: input.degree ?? null,
    },
  };
}
