import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const revalidateTag = vi.fn();
vi.mock('next/cache', () => ({ revalidateTag: (...a: unknown[]) => revalidateTag(...a) }));

const { POST } = await import('../route.ts');
const { NOTICES_TAG } = await import('@/lib/eligibility/series.ts');

/** The refresh address (D50): `npm run notices:set -- --apply` calls it so a new notice shows at once, not next day. */
const SECRET = 'test-secret-0123456789abcdef0123456789';
const call = (auth?: string) => POST(new Request('http://x/api/revalidate/notices', { method: 'POST', headers: auth ? { authorization: auth } : {} }));

describe('POST /api/revalidate/notices', () => {
  beforeEach(() => {
    vi.stubEnv('NOTICES_REVALIDATE_SECRET', SECRET);
    revalidateTag.mockClear();
  });
  afterEach(() => vi.unstubAllEnvs());

  it('expires the notices at once with the secret', async () => {
    const res = await call(`Bearer ${SECRET}`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(revalidateTag).toHaveBeenCalledWith(NOTICES_TAG, { expire: 0 });
  });

  it('refuses no secret, a wrong one, or one of another length, and expires nothing', async () => {
    for (const auth of [undefined, `Bearer ${SECRET.slice(0, -1)}x`, `Bearer ${SECRET}x`, SECRET, 'Bearer ']) {
      const res = await call(auth);
      expect(res.status).toBe(401);
      expect(await res.json()).toEqual({ ok: false, error: 'unauthorised' });
    }
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it('refuses everyone when the server has no secret set, even an empty bearer', async () => {
    vi.stubEnv('NOTICES_REVALIDATE_SECRET', '');
    expect((await call('Bearer ')).status).toBe(401);
    expect((await call(`Bearer ${SECRET}`)).status).toBe(401);
    expect(revalidateTag).not.toHaveBeenCalled();
  });
});
