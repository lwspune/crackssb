import { randomBytes } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { FIXTURE_ITEM_PREFIX, buildWorld, hasDatabase, leftovers, serviceClient } from './helpers/world.ts';
import type { World } from './helpers/world.ts';
import { ENTRY_RULES } from '../../eligibility/entries.ts';
import { buildEntries } from '../../eligibility/series.ts';
import { loadSeries } from '../../lib/eligibility/series.ts';

/**
 * Exam notices in the database (0026, D50). Anyone reads them; only the service role writes, through apply_notice,
 * all or nothing. The database itself refuses a birth range that is not the printed ages counted back to the day, dates
 * out of order, and a calendar date standing in for a sitting's own notice; every change is kept in the history.
 */
describe.skipIf(!hasDatabase)('exam notices', () => {
  let world: World;
  const service = serviceClient();
  const visitor = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '', process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '', {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const tag = `${FIXTURE_ITEM_PREFIX}${randomBytes(3).toString('hex')}`;
  const notice = { id: `${tag}-notice`, title: 'Test notice for the database suite', dated: '2026-12-01', url: 'https://www.upsc.gov.in/test-fixture.pdf' };
  const calendar = { id: `${tag}-calendar`, title: 'Test calendar for the database suite', dated: '2026-05-20', url: 'https://www.upsc.gov.in/test-calendar.pdf' };
  // An NDA-shaped sitting: 16½ to 19½ on 1 Jan 2028.
  const sitting = {
    entry_id: tag, series_id: 'one', notice_id: notice.id, notified: true, label_template: 'Test (I) {n}', label_base: 2027, label_step: 1,
    apply_from: '2026-12-02', apply_by: '2026-12-22', exam: '2027-04-11', starts: '2028-01-01', age_on: '2028-01-01',
    age_min: 16.5, age_max: 19.5, born_from: '2008-07-01', born_to: '2011-07-01', read_on: '2026-12-03',
  };
  const apply = (client: typeof service, p: object) => client.rpc('apply_notice', { p });
  const row = async () => (await service.from('exam_series').select('*').eq('entry_id', tag).eq('series_id', 'one').single()).data;

  beforeAll(async () => {
    world = await buildWorld({ head: { role: 'org_admin', org: 'a', dob: null } });
  });

  afterAll(async () => {
    await service.from('exam_series').delete().like('entry_id', `${FIXTURE_ITEM_PREFIX}%`);
    await service.from('exam_series_history').delete().like('entry_id', `${FIXTURE_ITEM_PREFIX}%`);
    await service.from('exam_notices').delete().like('id', `${FIXTURE_ITEM_PREFIX}%`);
    await world?.destroy();
    expect(await leftovers(service)).toEqual([]);
  });

  it('holds a sitting series for every entry the code knows, which the site can read as a visitor and build', async () => {
    const data = await loadSeries();
    const entries = buildEntries(data);
    expect(entries.map((e) => e.id)).toEqual(ENTRY_RULES.map((e) => e.id));
    for (const e of entries) expect(e.series.length, e.id).toBeGreaterThan(0);
  });

  it('writes a notice and its sitting through apply_notice, on the service role only', async () => {
    expect((await apply(visitor, { notices: [notice], series: [sitting] })).error).not.toBeNull();
    expect((await apply(world.people.head.client, { notices: [notice], series: [sitting] })).error).not.toBeNull();
    expect((await apply(service, { notices: [notice, calendar], series: [sitting] })).error).toBeNull();
    expect(await row()).toMatchObject({ born_from: '2008-07-01', born_to: '2011-07-01', notified: true });
  });

  it('lets no visitor or signed-in user write the tables directly', async () => {
    for (const client of [visitor, world.people.head.client]) {
      await client.from('exam_series').update({ apply_by: '2026-12-21' }).eq('entry_id', tag);
      await client.from('exam_series').delete().eq('entry_id', tag);
      const insert = await client.from('exam_notices').insert({ ...notice, id: `${tag}-x` });
      expect(insert.error).not.toBeNull();
    }
    expect(await row()).toMatchObject({ apply_by: '2026-12-22' });
    expect((await visitor.from('exam_series_history').select('id').eq('entry_id', tag)).data ?? []).toEqual([]);
  });

  it('refuses a birth range a day off the printed ages, and accepts the oldest end a day later', async () => {
    const off = await apply(service, { series: [{ ...sitting, born_to: '2011-07-02' }] });
    expect(off.error?.message).toMatch(/exam_series_youngest_as_printed/);
    const early = await apply(service, { series: [{ ...sitting, born_from: '2008-06-30' }] });
    expect(early.error?.message).toMatch(/exam_series_oldest_as_printed/);
    expect((await apply(service, { series: [{ ...sitting, born_from: '2008-07-02' }] })).error).toBeNull();
    expect((await apply(service, { series: [sitting] })).error).toBeNull();
  });

  it('refuses dates out of order', async () => {
    expect((await apply(service, { series: [{ ...sitting, exam: '2028-02-01' }] })).error?.message).toMatch(/exam_series_exam_order/);
    expect((await apply(service, { series: [{ ...sitting, apply_from: '2026-12-23' }] })).error?.message).toMatch(/exam_series_apply_order/);
  });

  it('changes nothing when any part fails: all or nothing', async () => {
    const other = { ...notice, id: `${tag}-never` };
    const r = await apply(service, { notices: [other], series: [{ ...sitting, born_to: '2011-07-02' }] });
    expect(r.error).not.toBeNull();
    expect((await service.from('exam_notices').select('id').eq('id', other.id)).data).toEqual([]);
  });

  it('dates a later sitting from a calendar, never the anchor’s own, and makes a moved anchor drop it first', async () => {
    const dated = { entry_id: tag, series_id: 'one', label: 'Test (I) 2028', source_id: calendar.id, apply_from: '2027-12-01', apply_by: '2027-12-21', exam: '2028-04-09' };
    expect((await apply(service, { schedule_set: [{ ...dated, label: 'Test (I) 2027' }] })).error?.message).toMatch(/not one of the next three/);
    expect((await apply(service, { schedule_set: [{ ...dated, label: 'Test (I) 2031' }] })).error?.message).toMatch(/not one of the next three/);
    expect((await apply(service, { schedule_set: [dated] })).error).toBeNull();

    // The 2028 notice arrives: moving the anchor onto it while the calendar still dates it is refused, dropping it works.
    const moved = { ...sitting, label_base: 2028, apply_from: '2027-12-01', apply_by: '2027-12-21', exam: '2028-04-09', starts: '2029-01-01', age_on: '2029-01-01', born_from: '2009-07-01', born_to: '2012-07-01' };
    expect((await apply(service, { series: [moved] })).error?.message).toMatch(/drop the calendar dates/);
    expect((await apply(service, { schedule_drop: [{ entry_id: tag, series_id: 'one', label: 'Test (I) 2028' }], series: [moved] })).error).toBeNull();
    expect(await row()).toMatchObject({ label_base: 2028, born_to: '2012-07-01' });
  });

  it('keeps every earlier version of a sitting', async () => {
    const { data } = await service.from('exam_series_history').select('old_row').eq('entry_id', tag).order('id');
    const bases = (data ?? []).map((h) => (h.old_row as { label_base: number }).label_base);
    expect(bases.length).toBeGreaterThanOrEqual(3);
    expect(bases).toContain(2027);
  });
});
