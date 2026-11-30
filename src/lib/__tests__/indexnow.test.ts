import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import sitemap from '@/app/sitemap.ts';
import { SITE_URL } from '@/lib/site.ts';
import { INDEXNOW_KEY, indexNowBody, sitemapUrls } from '../indexnow.ts';

/** IndexNow tells Bing (and through it ChatGPT search and Copilot) which pages changed, on every production deploy. */
describe('IndexNow', () => {
  it('has a key IndexNow accepts, served as a file holding exactly that key', () => {
    expect(INDEXNOW_KEY).toMatch(/^[a-zA-Z0-9-]{8,128}$/);
    expect(readFileSync(`public/${INDEXNOW_KEY}.txt`, 'utf8')).toBe(INDEXNOW_KEY);
  });

  it('reads the page addresses out of a sitemap, entities decoded', () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
<url>
<loc>https://cadetprep.in</loc>
</url>
<url><loc>https://cadetprep.in/a?x=1&amp;y=2</loc></url>
</urlset>`;
    expect(sitemapUrls(xml)).toEqual(['https://cadetprep.in', 'https://cadetprep.in/a?x=1&y=2']);
  });

  it('sends every sitemap page for the live host, with the key file to prove it is ours', () => {
    const urls = sitemap().map((e) => e.url);
    expect(indexNowBody(SITE_URL, urls)).toEqual({
      host: 'cadetprep.in',
      key: INDEXNOW_KEY,
      keyLocation: `${SITE_URL}/${INDEXNOW_KEY}.txt`,
      urlList: urls,
    });
  });

  it('refuses an empty list or a page on another host, which IndexNow would reject whole', () => {
    expect(() => indexNowBody(SITE_URL, [])).toThrow(/no pages/);
    expect(() => indexNowBody(SITE_URL, [`${SITE_URL}/x`, 'https://crackssbai.vercel.app/x'])).toThrow(/crackssbai\.vercel\.app/);
  });
});
