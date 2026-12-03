import { describe, it, expect, vi, beforeEach } from 'vitest';

const rpc = vi.fn();
vi.mock('@/lib/supabase/admin.ts', () => ({ createSupabaseAdmin: () => ({ rpc }) }));
const loadEntries = vi.fn();
vi.mock('@/lib/eligibility/series.ts', () => ({ loadEntries: () => loadEntries() }));
const { ENTRIES } = await import('@/eligibility/__tests__/fixture.ts');

const { saveLead } = await import('../lead.ts');

/** The attempts calculator's lead (D44 amended): checked here first, then by the database (0022). */
const input = {
  name: 'Test Candidate', exam: 'nda',
  phone: '98765 43210', city: 'Pune', consent: true,
  dob: '2010-01-15', gender: 'male', marital: 'unmarried', stage: { kind: 'school', cls: 11 }, stream: 'pcm',
} as const;

beforeEach(() => {
  rpc.mockReset();
  rpc.mockResolvedValue({ data: null, error: null });
  loadEntries.mockReset();
  loadEntries.mockResolvedValue(ENTRIES);
});

describe('saveLead', () => {
  it('saves everything entered, with the entries the server works out as open', async () => {
    expect(await saveLead(input)).toEqual({ ok: true });
    expect(rpc).toHaveBeenCalledTimes(1);
    const [fn, args] = rpc.mock.calls[0];
    expect(fn).toBe('submit_lead');
    expect(args).toMatchObject({ p_name: 'Test Candidate', p_exam_interest: 'nda', p_marital: 'unmarried', p_phone: '+919876543210', p_city: 'Pune', p_dob: '2010-01-15', p_stage: 'school', p_cls: 11, p_stream: 'pcm' });
    expect(args.p_consent_text).toMatch(/CadetPrep/);
    expect(args.p_entries_open).toContain('nda');
    expect(args.p_entries_open).not.toContain('aissee-6');
  });

  it('refuses a bad field before reaching the database', async () => {
    expect(await saveLead({ ...input, phone: '123' })).toMatchObject({ ok: false, field: 'phone' });
    expect(await saveLead({ ...input, consent: false })).toMatchObject({ ok: false, field: 'consent' });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('tells a bot it worked and saves nothing', async () => {
    expect(await saveLead({ ...input, website: 'https://spam.example' })).toEqual({ ok: true });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('says plainly when one number has sent too many', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'rate_limited' } });
    expect(await saveLead(input)).toMatchObject({ ok: false, message: expect.stringMatching(/too many/i) });
  });

  it('asks to try again when the database cannot be reached', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'fetch failed' } });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await saveLead(input)).toMatchObject({ ok: false, message: expect.stringMatching(/try again/i) });
  });

  it('asks to try again, and keeps nothing, when the sittings cannot be read (D50)', async () => {
    loadEntries.mockRejectedValue(new Error('exam series: fetch failed'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await saveLead(input)).toMatchObject({ ok: false, message: expect.stringMatching(/try again/i) });
    expect(rpc).not.toHaveBeenCalled();
  });
});
