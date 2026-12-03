import { randomBytes } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import type { SupabaseClient } from '@supabase/supabase-js';
import { STAFF_MADE } from '../../admin/users.ts';

/**
 * A throwaway world for the access tests: two academies, their candidates and
 * mentors, a solo candidate, and two minors. Built with the service role,
 * torn down the same way. Everything carries this run's tag, so cleanup can
 * find it and the leftover check can prove it found all of it.
 *
 * Emails use the reserved `.invalid` TLD (RFC 2606): nothing can ever be sent
 * to a fixture.
 */

export const FIXTURE_DOMAIN = 'test.crackssb.invalid';
export const FIXTURE_ORG_PREFIX = 'test-';
/** Fixture item ids start with this; no seeded item id does (they start with the instrument, e.g. `oir-`). */
export const FIXTURE_ITEM_PREFIX = 'test-';
/** Fixture leads' city starts with this (0022): a city has no digits, so a run's tag follows it in letters. */
export const FIXTURE_LEAD_CITY_PREFIX = 'Testfixture ';

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';

export const hasDatabase = Boolean(URL && ANON && SERVICE);

const noSession = { auth: { persistSession: false, autoRefreshToken: false } };

export function serviceClient(): SupabaseClient {
  return createClient(URL, SERVICE, noSession);
}

export interface Person {
  readonly id: string;
  readonly email: string;
  readonly client: SupabaseClient;
}

interface PersonSpec {
  readonly role: 'candidate' | 'mentor' | 'org_admin' | 'superadmin';
  readonly org: string | null;
  /** null: not known — a date of birth is optional (D37). */
  readonly dob: string | null;
  readonly guardianConsent?: boolean;
  /** false: never signed in (its client has no session). The auth server rate-limits sign-ins, and some people are only ever targets. */
  readonly signIn?: boolean;
}

/** An ISO date `years` before today — for building minors that stay minors whenever the suite runs. */
export function yearsAgo(years: number): string {
  const d = new Date();
  d.setUTCFullYear(d.getUTCFullYear() - years);
  return d.toISOString().slice(0, 10);
}

/**
 * Sign in, waiting out the auth server's rate limit. Supabase allows bursts of
 * 30 sign-ins per IP on /auth/v1/token, refilled at one every two seconds; the
 * suite signs in more people than that in a couple of minutes, so a refused
 * sign-in waits and tries again (up to a minute, inside the hook timeout).
 */
async function signInPaced(client: SupabaseClient, email: string, password: string) {
  for (let attempt = 0; ; attempt++) {
    const result = await client.auth.signInWithPassword({ email, password });
    if (!result.error || !/rate limit/i.test(result.error.message) || attempt >= 20) return result;
    await new Promise((r) => setTimeout(r, 3000));
  }
}

export interface World {
  readonly run: string;
  readonly orgs: { readonly a: string; readonly b: string };
  readonly people: Readonly<Record<string, Person>>;
  readonly service: SupabaseClient;
  destroy(): Promise<void>;
}

export async function buildWorld(specs: Readonly<Record<string, PersonSpec>>): Promise<World> {
  const service = serviceClient();
  const run = `t${Date.now().toString(36)}${randomBytes(2).toString('hex')}`;
  const userIds: string[] = [];
  const orgIds: string[] = [];

  const destroy = async () => {
    // Deleting the auth user cascades to profile → sessions → responses → uploads.
    for (const id of userIds) await service.auth.admin.deleteUser(id);
    if (orgIds.length) await service.from('organisations').delete().in('id', orgIds);
  };

  try {
    const orgs: Record<'a' | 'b', string> = { a: '', b: '' };
    for (const key of ['a', 'b'] as const) {
      const { data, error } = await service
        .from('organisations')
        .insert({ name: `Test academy ${key.toUpperCase()}`, slug: `${FIXTURE_ORG_PREFIX}${run}-${key}`, type: 'academy' })
        .select('id')
        .single();
      if (error) throw new Error(`org ${key}: ${error.message}`);
      orgs[key] = data.id;
      orgIds.push(data.id);
    }

    const people: Record<string, Person> = {};
    for (const [label, spec] of Object.entries(specs)) {
      const email = `${run}-${label}@${FIXTURE_DOMAIN}`.toLowerCase();
      const password = randomBytes(18).toString('base64url');
      const created = await service.auth.admin.createUser({ email, password, email_confirm: true, app_metadata: STAFF_MADE });
      if (created.error || !created.data.user) throw new Error(`user ${label}: ${created.error?.message}`);
      const id = created.data.user.id;
      userIds.push(id);

      const org = spec.org === 'a' ? orgs.a : spec.org === 'b' ? orgs.b : null;
      const { error: profileError } = await service.from('profiles').insert({
        id,
        email,
        role: spec.role,
        org_id: org,
        full_name: `Fixture ${label}`,
        dob: spec.dob,
        guardian_consent_at: spec.guardianConsent ? new Date().toISOString() : null,
      });
      if (profileError) throw new Error(`profile ${label}: ${profileError.message}`);

      const client = createClient(URL, ANON, noSession);
      if (spec.signIn !== false) {
        const signIn = await signInPaced(client, email, password);
        if (signIn.error) throw new Error(`sign-in ${label}: ${signIn.error.message}`);
      }
      people[label] = { id, email, client };
    }

    return { run, orgs, people, service, destroy };
  } catch (e) {
    await destroy();
    throw e;
  }
}

/** Anything a test run ever created that is still here. Must be empty after every run. */
export async function leftovers(service: SupabaseClient): Promise<string[]> {
  const found: string[] = [];
  for (let page = 1; ; page++) {
    const { data, error } = await service.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error(`listUsers: ${error.message}`);
    for (const u of data.users) if (u.email?.endsWith(`@${FIXTURE_DOMAIN}`)) found.push(`user ${u.email}`);
    if (data.users.length < 1000) break;
  }
  const { data: orgs, error } = await service.from('organisations').select('slug').like('slug', `${FIXTURE_ORG_PREFIX}%`);
  if (error) throw new Error(`orgs: ${error.message}`);
  for (const o of orgs ?? []) found.push(`org ${o.slug}`);
  const { data: items, error: itemsError } = await service.from('items').select('id').like('id', `${FIXTURE_ITEM_PREFIX}%`);
  if (itemsError) throw new Error(`items: ${itemsError.message}`);
  for (const i of items ?? []) found.push(`item ${i.id}`);
  const { data: tests, error: testsError } = await service.from('tests').select('id').like('id', `${FIXTURE_ITEM_PREFIX}%`);
  if (testsError) throw new Error(`tests: ${testsError.message}`);
  for (const t of tests ?? []) found.push(`test ${t.id}`);
  const { data: leads, error: leadsError } = await service.from('leads').select('city').like('city', `${FIXTURE_LEAD_CITY_PREFIX}%`);
  if (leadsError) throw new Error(`leads: ${leadsError.message}`);
  for (const l of leads ?? []) found.push(`lead ${l.city}`);
  // Exam notices (0026): fixture notices and sittings use the item prefix too; their history rows go with them.
  for (const [table, column] of [['exam_notices', 'id'], ['exam_series', 'entry_id'], ['exam_series_history', 'entry_id']] as const) {
    const { data: rows, error: rowsError } = await service.from(table).select(column).like(column, `${FIXTURE_ITEM_PREFIX}%`);
    if (rowsError) throw new Error(`${table}: ${rowsError.message}`);
    for (const r of (rows ?? []) as Record<string, string>[]) found.push(`${table} ${r[column]}`);
  }
  return found;
}
