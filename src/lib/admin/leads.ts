import type { SupabaseClient } from '@supabase/supabase-js';
import { allPages } from '../supabase/pages.ts';

/**
 * Leads from the attempts calculator (D44 amended, 0022), newest first, as the signed-in user: row level security
 * lets only the superadmin read them, so anyone else gets none. Server-only.
 */

export interface LeadRow {
  readonly id: string;
  readonly createdAt: string;
  readonly phone: string;
  readonly city: string;
  readonly dob: string;
  readonly gender: 'male' | 'female';
  readonly marital: string;
  readonly stage: 'school' | 'passed12' | 'college' | 'graduate';
  readonly cls: number | null;
  readonly collegeYear: number | null;
  readonly degreeLength: number | null;
  readonly stream: string | null;
  readonly degree: string | null;
  readonly entriesOpen: readonly string[];
}

type Raw = {
  id: string; created_at: string; phone: string; city: string; dob: string; gender: 'male' | 'female'; marital: string;
  stage: LeadRow['stage']; cls: number | null; college_year: number | null; degree_length: number | null;
  stream: string | null; degree: string | null; entries_open: string[];
};

export async function loadLeads(client: SupabaseClient): Promise<LeadRow[]> {
  const rows = await allPages<Raw>('the leads', (from, to) =>
    client
      .from('leads')
      .select('id, created_at, phone, city, dob, gender, marital, stage, cls, college_year, degree_length, stream, degree, entries_open')
      .order('created_at', { ascending: false })
      .order('id')
      .range(from, to),
  );
  return rows.map((r) => ({
    id: r.id, createdAt: r.created_at, phone: r.phone, city: r.city, dob: r.dob, gender: r.gender, marital: r.marital,
    stage: r.stage, cls: r.cls, collegeYear: r.college_year, degreeLength: r.degree_length, stream: r.stream, degree: r.degree,
    entriesOpen: r.entries_open,
  }));
}
