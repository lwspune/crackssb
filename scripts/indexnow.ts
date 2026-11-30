/**
 * Tell IndexNow (Bing, and through it ChatGPT search and Copilot) about every page in the live sitemap.
 * Run after a production deploy: .github/workflows/indexnow.yml does, or by hand with `npm run indexnow`.
 *
 * Reads the sitemap from the live site, so it sends what is actually served. Checks the key file is live first:
 * IndexNow fetches it to prove the site is ours, and a request it cannot verify is dropped without a word.
 */
import { BRAND } from '../src/ui/brand.ts';
import { INDEXNOW_ENDPOINT, indexNowBody, sitemapUrls } from '../src/lib/indexnow.ts';

const SITE = `https://${BRAND.domain}`;
const TRIES = 3;
const WAIT_MS = 20_000;

async function text(url: string): Promise<string> {
  const res = await fetch(url, { redirect: 'manual' });
  if (res.status !== 200) throw new Error(`${url} returned ${res.status}`);
  return res.text();
}

/** A deploy can be marked ready a moment before its alias serves it, so a failed read is tried again. */
async function retry<T>(what: string, fn: () => Promise<T>): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (e) {
      if (i >= TRIES) throw new Error(`${what}: ${(e as Error).message}`);
      await new Promise((r) => setTimeout(r, WAIT_MS));
    }
  }
}

const urls = await retry('sitemap', async () => sitemapUrls(await text(`${SITE}/sitemap.xml`)));
const body = indexNowBody(SITE, urls);
await retry('key file', async () => {
  const served = (await text(body.keyLocation)).trim();
  if (served !== body.key) throw new Error(`${body.keyLocation} does not hold the key`);
});

const res = await fetch(INDEXNOW_ENDPOINT, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify(body),
});
// 200: received. 202: received, key still being checked. Anything else is a refusal.
if (res.status !== 200 && res.status !== 202) {
  console.error(`IndexNow refused (${res.status}): ${await res.text()}`);
  process.exit(1);
}
console.log(`IndexNow ${res.status}: ${body.urlList.length} pages sent for ${body.host}`);
