import { randomBytes } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { FIXTURE_LEAD_CITY_PREFIX, buildWorld, hasDatabase, leftovers, serviceClient } from './helpers/world.ts';
import type { World } from './helpers/world.ts';
import { loadLeads } from '../../lib/admin/leads.ts';

/**
 * Leads from the attempts calculator (D44 amended, 0022, 0023). Only the server keeps one, through submit_lead
 * after the saveLead action's checks: no visitor or signed-in user can call it or touch the table. Nobody but the
 * superadmin reads them; the database refuses a bad number, city or date of birth itself, and more than five from
 * one number in a day.
 */
describe.skipIf(!hasDatabase)('leads', () => {
  let world: World;
  const service = serviceClient();
  const visitor = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '', process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '', {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  // A city has no digits (0022), so the run's tag is spelt in letters.
  const n = randomBytes(4).readUInt32BE(0);
  const city = `${FIXTURE_LEAD_CITY_PREFIX}${n.toString(16).replace(/./g, (c) => 'abcdefghijklmnop'[Number.parseInt(c, 16)])}`;
  const phone = `+919${String(n % 1_000_000_000).padStart(9, '0')}`;
  const lead = {
    p_name: 'Test Candidate', p_exam_interest: 'nda',
    p_phone: phone, p_city: city, p_consent_text: 'I agree.', p_dob: '2010-01-15', p_gender: 'male', p_marital: 'unmarried',
    p_stage: 'school', p_cls: 11, p_college_year: null, p_degree_length: null, p_stream: 'pcm', p_degree: null,
    p_entries_open: ['nda', 'tes'],
  };

  beforeAll(async () => {
    world = await buildWorld({
      owner: { role: 'superadmin', org: null, dob: null },
      head: { role: 'org_admin', org: 'a', dob: null },
    });
  });

  afterAll(async () => {
    await service.from('leads').delete().like('city', `${FIXTURE_LEAD_CITY_PREFIX}%`);
    await world?.destroy();
    expect(await leftovers(service)).toEqual([]);
  });

  it('takes a lead from the server, and keeps everything entered', async () => {
    const { error } = await service.rpc('submit_lead', lead);
    expect(error).toBeNull();
    const { data } = await service.from('leads').select('*').eq('city', city);
    expect(data).toHaveLength(1);
    expect(data?.[0]).toMatchObject({ name: 'Test Candidate', exam_interest: 'nda', phone, dob: '2010-01-15', stage: 'school', cls: 11, stream: 'pcm', entries_open: ['nda', 'tes'], source: 'attempts-calculator' });
    expect(data?.[0].consent_text).toBe('I agree.');
  });

  it('lets no visitor or signed-in user keep a lead past the server’s checks', async () => {
    expect((await visitor.rpc('submit_lead', lead)).error).not.toBeNull();
    expect((await world.people.head.client.rpc('submit_lead', lead)).error).not.toBeNull();
  });

  it('lets no visitor read or write the table directly', async () => {
    const read = await visitor.from('leads').select('id').eq('city', city);
    expect(read.data ?? []).toEqual([]);
    const write = await visitor.from('leads').insert({ phone, city, consent_text: 'x', dob: '2010-01-15', gender: 'male', marital: 'unmarried', stage: 'school' });
    expect(write.error).not.toBeNull();
  });

  it('shows leads to the superadmin only', async () => {
    const owner = await loadLeads(world.people.owner.client);
    expect(owner.some((l) => l.city === city)).toBe(true);
    const head = await world.people.head.client.from('leads').select('id').eq('city', city);
    expect(head.data ?? []).toEqual([]);
  });

  it('keeps marital status blank when it was not asked, and no exam when none was chosen (0024)', async () => {
    const { error } = await service.rpc('submit_lead', { ...lead, p_marital: null, p_exam_interest: null, p_cls: 7, p_stream: null });
    expect(error).toBeNull();
    const { data } = await service.from('leads').select('marital, exam_interest').eq('city', city).eq('cls', 7);
    expect(data).toEqual([{ marital: null, exam_interest: null }]);
  });

  it('refuses a bad name, exam, number, city or date of birth itself', async () => {
    for (const bad of [
      { p_name: null }, { p_name: 'A' }, { p_name: 'Agent 007' }, { p_exam_interest: 'upsc' },
      { p_phone: '+915876543210' }, { p_phone: '9876543210' }, { p_city: 'x' }, { p_city: `${city}<b>` }, { p_dob: '2031-01-01' }, { p_stage: 'school', p_cls: 3 },
    ]) {
      const { error } = await service.rpc('submit_lead', { ...lead, ...bad });
      expect(error, JSON.stringify(bad)).not.toBeNull();
    }
  });

  it('takes at most five from one number in a day', async () => {
    const { count } = await service.from('leads').select('id', { count: 'exact', head: true }).eq('phone', phone);
    for (let i = count ?? 0; i < 5; i++) expect((await service.rpc('submit_lead', lead)).error).toBeNull();
    const sixth = await service.rpc('submit_lead', lead);
    expect(sixth.error?.message).toMatch(/rate_limited/);
  });
});
