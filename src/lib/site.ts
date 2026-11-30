import { BRAND } from '@/ui/brand.ts';

/** The live address (D30): canonical links, the sitemap and structured data all point here. */
export const SITE_URL = `https://${BRAND.domain}`;

/**
 * Proof of ownership for search consoles, as `<meta>` tags on every page. Bing Webmaster Tools (D47): verified by the
 * meta tag because cadetprep.in's Search Console is not under the account Bing imports from. Remove it and Bing
 * unverifies the site. The code is public by design.
 */
export const SITE_VERIFICATION = { other: { 'msvalidate.01': 'D7594D89D59BE46232518B5D0A290C81' } };

/** Structured data as a `<script type="application/ld+json">` body. `<` is escaped so the data can never close the tag (Next.js's JSON-LD guide). */
export function jsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

/** Who runs the site, for search and AI engines: schema.org Organization and WebSite. */
export function siteJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'Organization', '@id': `${SITE_URL}/#org`, name: BRAND.name, url: SITE_URL, logo: `${SITE_URL}/apple-icon` },
      { '@type': 'WebSite', '@id': `${SITE_URL}/#site`, name: BRAND.name, url: SITE_URL, inLanguage: 'en-IN', publisher: { '@id': `${SITE_URL}/#org` } },
    ],
  };
}
