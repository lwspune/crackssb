import Link from 'next/link';
import { BRAND } from '@/ui/brand.ts';
import { Mark } from '@/ui/icons.tsx';

/** The header and footer of the public pages (D43): the landing page and the guides. No app shell, no session. */

export function PublicHeader() {
  return (
    <header data-surface="navy" className="bg-navy text-navy-foreground">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6 md:px-10">
        <Link href="/" className="flex min-h-11 items-center gap-2.5 rounded-lg" aria-label={`${BRAND.name} home`}>
          <span className="grid size-9 place-items-center rounded-lg bg-white/5 ring-1 ring-white/10">
            <Mark width={22} height={22} className="text-navy-accent" />
          </span>
          <span className="text-lg font-bold tracking-tight">
            {BRAND.lead}<span className="text-navy-accent">{BRAND.accent}</span>
          </span>
        </Link>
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
        <Link href="/privacy" className="inline-flex min-h-11 items-center px-2 hover:underline">Privacy</Link>
        <Link href="/login" className="inline-flex min-h-11 items-center px-2 hover:underline">Sign in</Link>
      </nav>
    </footer>
  );
}
