// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import { PublicFooter, PublicHeader } from '../PublicChrome.tsx';

afterEach(cleanup);

/** The public pages' header and footer (D43, D44): the visitor's tabs, and the written exam sent to PYQ Vault. */
describe('PublicHeader', () => {
  it('has the visitor’s tabs: the SSB guide, the attempts calculator, and written mocks on PYQ Vault', () => {
    render(<PublicHeader />);
    const nav = screen.getByRole('navigation', { name: /main/i });
    const href = (name: RegExp) => (within(nav).getByRole('link', { name }) as HTMLAnchorElement).getAttribute('href');
    expect(href(/^ssb/i)).toBe('/ssb-interview');
    expect(href(/^attempts calculator/i)).toBe('/attempts-calculator');
    expect(href(/written mocks.*pyq vault/i)).toBe('https://www.pyqvault.com/mock');
    const mocks = within(nav).getByRole('link', { name: /written mocks.*opens in a new tab/i }) as HTMLAnchorElement;
    expect([mocks.target, mocks.rel]).toEqual(['_blank', 'noopener']);
    expect(screen.getByRole('link', { name: /sign in/i }).getAttribute('href')).toBe('/login');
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
