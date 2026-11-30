import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { SITE_URL, SITE_VERIFICATION, jsonLd, siteJsonLd } from '../site.ts';

describe('SITE_URL', () => {
  it('is the live address over https, with no trailing slash', () => {
    expect(SITE_URL).toBe('https://cadetprep.in');
  });
});

describe('jsonLd — structured data as a script body', () => {
  it('cannot close its own script tag, whatever the data holds', () => {
    const out = jsonLd({ name: '</script><script>alert(1)</script>' });
    expect(out).not.toContain('<');
    expect(JSON.parse(out)).toEqual({ name: '</script><script>alert(1)</script>' });
  });
});

describe('siteJsonLd — who runs the site, for search and AI engines', () => {
  it('names the organisation and the website at the live address', () => {
    const graph = siteJsonLd()['@graph'];
    expect(graph.map((n) => n['@type'])).toEqual(['Organization', 'WebSite']);
    for (const n of graph) {
      expect(n.name).toBe('CadetPrep');
      expect(n.url).toBe(SITE_URL);
    }
  });
});

describe('SITE_VERIFICATION', () => {
  it('carries the Bing Webmaster Tools code, and the root layout publishes it on every page, the home page included', () => {
    expect(SITE_VERIFICATION).toEqual({ other: { 'msvalidate.01': 'D7594D89D59BE46232518B5D0A290C81' } });
    expect(readFileSync('src/app/layout.tsx', 'utf8')).toMatch(/verification: SITE_VERIFICATION/);
  });
});
