import { timingSafeEqual } from 'node:crypto';
import { revalidateTag } from 'next/cache';
import { NOTICES_TAG } from '@/lib/eligibility/series.ts';

/**
 * The refresh address (D50). `npm run notices:set -- --apply` calls it after writing a notice, so the age-limit pages and
 * the calculator read the new sittings at once instead of at their next daily rebuild. Only the bearer of
 * NOTICES_REVALIDATE_SECRET may call it; with none set, nobody can. It changes no data, only when the pages re-read it.
 */

const refuse = () => Response.json({ ok: false, error: 'unauthorised' }, { status: 401 });

function authorised(header: string | null): boolean {
  const secret = process.env.NOTICES_REVALIDATE_SECRET ?? '';
  if (secret.length < 32 || !header?.startsWith('Bearer ')) return false;
  const given = Buffer.from(header.slice('Bearer '.length));
  const want = Buffer.from(secret);
  return given.length === want.length && timingSafeEqual(given, want);
}

export async function POST(request: Request): Promise<Response> {
  if (!authorised(request.headers.get('authorization'))) return refuse();
  revalidateTag(NOTICES_TAG, { expire: 0 });
  return Response.json({ ok: true });
}
