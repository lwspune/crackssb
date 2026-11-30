/**
 * IndexNow: one request tells Bing, Yandex, Seznam and Naver which pages changed. Bing feeds ChatGPT search and
 * Copilot, so this is how a new or updated guide reaches AI answers quickly. `scripts/indexnow.ts` sends the live
 * sitemap after every production deploy (.github/workflows/indexnow.yml).
 *
 * The key is public by design: IndexNow checks it by fetching `public/<key>.txt` from the site, which proves the
 * sender controls the host. No imports, so the script can load this file with plain Node.
 */
export const INDEXNOW_KEY = 'cfbc404787162f9df303fa60d2f724c6';

export const INDEXNOW_ENDPOINT = 'https://api.indexnow.org/indexnow';

const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'" };

/** The page addresses in a sitemap, in order, XML entities decoded. */
export function sitemapUrls(xml: string): string[] {
  return [...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)].map((m) => m[1].replace(/&(amp|lt|gt|quot|apos);/g, (e) => ENTITIES[e]));
}

export interface IndexNowBody {
  host: string;
  key: string;
  keyLocation: string;
  urlList: string[];
}

/** The request body for `siteUrl`'s pages. Throws on an empty list or a page on another host: IndexNow rejects the whole request. */
export function indexNowBody(siteUrl: string, urls: readonly string[]): IndexNowBody {
  if (urls.length === 0) throw new Error('IndexNow: no pages to send');
  const host = new URL(siteUrl).host;
  const foreign = urls.filter((u) => new URL(u).host !== host);
  if (foreign.length) throw new Error(`IndexNow: pages not on ${host}: ${foreign.join(', ')}`);
  return { host, key: INDEXNOW_KEY, keyLocation: `${siteUrl}/${INDEXNOW_KEY}.txt`, urlList: [...urls] };
}
