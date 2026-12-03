import { ENTRY_RULES } from '@/eligibility/entries.ts';
import type { LeadRow } from '@/lib/admin/leads.ts';

/** The owner's list of leads from the attempts calculator (D44 amended): how each row reads. Pure. */

export function stageLabel(r: LeadRow): string {
  switch (r.stage) {
    case 'school':
      return `Class ${r.cls}`;
    case 'college':
      return `Degree, year ${r.collegeYear} of ${r.degreeLength}`;
    case 'passed12':
      return 'Class 12 passed';
    case 'graduate':
      return 'Graduate';
  }
}

/** Whole years old on `day` (both `YYYY-MM-DD`). */
export function ageOn(dob: string, day: string): number {
  const years = Number(day.slice(0, 4)) - Number(dob.slice(0, 4));
  return day.slice(5) >= dob.slice(5) ? years : years - 1;
}

const NAMES = new Map(ENTRY_RULES.map((e) => [e.id, e.name]));

/** The open entries by name; an id no longer in ENTRY_RULES is shown as stored. */
export function entryNames(ids: readonly string[]): string[] {
  return ids.map((id) => NAMES.get(id) ?? id);
}

/** By city, or by digits anywhere in the number. */
export function searchLeads(rows: readonly LeadRow[], q: string): LeadRow[] {
  const s = q.trim().toLowerCase();
  if (!s) return [...rows];
  const digits = s.replace(/\D/g, '');
  return rows.filter((r) => r.city.toLowerCase().includes(s) || (digits.length >= 3 && r.phone.includes(digits)));
}

/** How many leads were made on or after `day` (`YYYY-MM-DD`, compared with the stored UTC time's date). */
export function leadsSince(rows: readonly LeadRow[], day: string): number {
  return rows.filter((r) => r.createdAt.slice(0, 10) >= day).length;
}
