// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import { PublicFooter, PublicHeader } from '../PublicChrome.tsx';

afterEach(cleanup);

/** The public pages' header and footer (D43, D44): the visitor's tabs, and the written exam sent to PYQ Vault. */
describe('PublicHeader', () => {
  it('has the visitor’s tabs: the SSB guide, the attempts calculator and the exams, all on this site (D48)', () => {
    render(<PublicHeader />);
    const nav = screen.getByRole('navigation', { name: /main/i });
    const links = within(nav).getAllByRole('link') as HTMLAnchorElement[];
    expect(links.map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
      ['SSB', '/ssb-interview'],
      ['Attempts calculator', '/attempts-calculator'],
      ['Exams', '/age-limit'],
    ]);
    // Each exam on /age-limit sends its written exam to PYQ Vault; the header no longer leaves the site.
    for (const a of links) expect(a.target).toBe('');
    expect(screen.getByRole('link', { name: /sign in/i }).getAttribute('href')).toBe('/login');
  });

  it('marks Exams on the age-limit hub and on each exam’s page', () => {
    for (const path of ['/age-limit', '/age-limit/nda']) {
      render(<PublicHeader current={path} />);
      expect(screen.getByRole('link', { name: 'Exams' }).getAttribute('aria-current')).toBe('page');
      cleanup();
    }
  });

  it('marks the page you are on', () => {
    render(<PublicHeader current="/attempts-calculator" />);
    expect(screen.getByRole('link', { name: /^attempts calculator/i }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('link', { name: /^ssb/i }).getAttribute('aria-current')).toBeNull();
  });
});

describe('PublicFooter', () => {
  it('points the written exam to PYQ Vault', () => {
    render(<PublicFooter />);
    const pyq = screen.getByRole('link', { name: /pyq vault.*opens in a new tab/i }) as HTMLAnchorElement;
    expect([pyq.getAttribute('href'), pyq.target]).toEqual(['https://www.pyqvault.com', '_blank']);
    expect(screen.getByRole('link', { name: /attempts calculator/i }).getAttribute('href')).toBe('/attempts-calculator');
  });

  it('links the age limits from every public page, so search engines find them', () => {
    render(<PublicFooter />);
    expect(screen.getByRole('link', { name: /^age limits$/i }).getAttribute('href')).toBe('/age-limit');
  });
});
