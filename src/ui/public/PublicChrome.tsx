import Link from 'next/link';
import { PYQ_VAULT } from '@/eligibility/entries.ts';
import { BRAND } from '@/ui/brand.ts';
import { Mark } from '@/ui/icons.tsx';

/**
 * The header and footer of the public pages (D43): the landing page, the guides and the calculator. No app shell,
 * no session. The written exam is PYQ Vault's (D44): its mocks are a tab here that leaves for that site.
 */

const TABS = [
  { href: '/ssb-interview', label: 'SSB' },
  { href: '/attempts-calculator', label: 'Attempts calculator' },
] as const;

const TAB = 'inline-flex min-h-11 items-center whitespace-nowrap rounded-lg px-3 text-sm font-semibold hover:bg-white/10';

function External() {
  return <span aria-hidden="true" className="ml-1 text-navy-muted">↗</span>;
}

export function PublicHeader({ current }: { current?: string }) {
  return (
    <header data-surface="navy" className="bg-navy text-navy-foreground">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-4 px-4 py-3 sm:px-6 md:flex-nowrap md:px-10 md:py-4">
        <Link href="/" className="flex min-h-11 items-center gap-2.5 rounded-lg" aria-label={`${BRAND.name} home`}>
          <span className="grid size-9 place-items-center rounded-lg bg-white/5 ring-1 ring-white/10">
            <Mark width={22} height={22} className="text-navy-accent" />
          </span>
          <span className="text-lg font-bold tracking-tight">
            {BRAND.lead}<span className="text-navy-accent">{BRAND.accent}</span>
          </span>
        </Link>
        <nav aria-label="Main" className="order-last -mx-3 w-[calc(100%+1.5rem)] overflow-x-auto md:order-none md:mx-0 md:ml-auto md:w-auto">
          <ul className="flex items-center gap-1">
            {TABS.map((t) => (
              <li key={t.href}>
                <Link
                  href={t.href}
                  aria-current={current === t.href ? 'page' : undefined}
                  className={`${TAB} aria-[current=page]:bg-white/10 aria-[current=page]:text-navy-accent`}
                >
                  {t.label}
                </Link>
              </li>
            ))}
            <li>
              <a href={`${PYQ_VAULT}/mock`} target="_blank" rel="noopener" className={TAB} aria-label="Written mocks on PYQ Vault (opens in a new tab)">
                Written mocks<External />
              </a>
            </li>
          </ul>
        </nav>
        <Link href="/login" className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold hover:bg-white/10">
          Sign in
        </Link>
      </div>
    </header>
  );
}

export function PublicFooter() {
  return (
    <footer className="mx-auto mt-16 flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 border-t px-4 py-8 text-sm text-muted-foreground sm:px-6 md:px-10">
      <span>
        {BRAND.name} · {BRAND.domain}
      </span>
      <nav aria-label="Footer" className="flex flex-wrap gap-2">
        <Link href="/ssb-interview" className="inline-flex min-h-11 items-center px-2 hover:underline">SSB guide</Link>
        <Link href="/attempts-calculator" className="inline-flex min-h-11 items-center px-2 hover:underline">Attempts calculator</Link>
        <Link href="/age-limit" className="inline-flex min-h-11 items-center px-2 hover:underline">Age limits</Link>
        <a href={PYQ_VAULT} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center px-2 hover:underline">
          Written exam: PYQ Vault<span className="sr-only"> (opens in a new tab)</span>
        </a>
        <Link href="/privacy" className="inline-flex min-h-11 items-center px-2 hover:underline">Privacy</Link>
        <Link href="/login" className="inline-flex min-h-11 items-center px-2 hover:underline">Sign in</Link>
      </nav>
    </footer>
  );
}
