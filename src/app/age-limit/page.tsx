import type { Metadata } from 'next';
import Link from 'next/link';
import { AGE_LIMIT_HUB, COMPARE, hubJsonLd, hubView } from '@/eligibility/age-limit.ts';
import { loadEntries } from '@/lib/eligibility/series.ts';
import { jsonLd, siteJsonLd } from '@/lib/site.ts';
import { todayInIndia } from '@/lib/today.ts';
import { BRAND } from '@/ui/brand.ts';
import { Contours } from '@/ui/parts.tsx';
import { PublicFooter, PublicHeader } from '@/ui/public/PublicChrome.tsx';

/** Every exam's age limit on one page, each linking to its own. Rebuilt daily, as the exam pages are. */

export const revalidate = 86400;

export const metadata: Metadata = {
  title: { absolute: `${AGE_LIMIT_HUB.title} | ${BRAND.name}` },
  description: AGE_LIMIT_HUB.description,
  alternates: { canonical: AGE_LIMIT_HUB.path },
};

export default async function AgeLimitHub() {
  const hub = hubView(todayInIndia(), await loadEntries());
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(siteJsonLd()) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(hubJsonLd(hub)) }} />
      <PublicHeader current={AGE_LIMIT_HUB.path} />

      <main>
        <section data-surface="navy" aria-labelledby="hub-h" className="relative isolate overflow-hidden bg-navy text-navy-foreground">
          <Contours className="-right-40 bottom-0 -z-10 w-[64rem] text-navy-border" />
          <div className="rise mx-auto w-full max-w-3xl px-4 pb-12 pt-8 sm:px-6 md:pb-16 md:pt-12">
            <nav aria-label="Breadcrumb">
              <ol className="flex items-center gap-2 text-sm text-navy-muted">
                <li><Link href="/" className="inline-flex min-h-11 min-w-11 items-center hover:underline">Home</Link></li>
                <li aria-hidden="true">/</li>
                <li aria-current="page">Age limits</li>
              </ol>
            </nav>
            <p className="eyebrow mt-4 text-navy-accent">Age limits · from the official notices</p>
            <h1 id="hub-h" className="mt-3 text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl">{AGE_LIMIT_HUB.heading}</h1>
            <p className="mt-5 text-lg text-navy-foreground/90">
              Each notice prints the birth dates it allows, counted on the day the course or school year starts. Pick an exam for its next sittings, to the day; its mocks open on PYQ Vault.
            </p>
          </div>
        </section>

        <div className="mx-auto w-full max-w-3xl px-4 sm:px-6">
          <div className="mt-10 overflow-hidden rounded-xl border bg-card shadow-card">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Age limits by exam, with the next sitting</caption>
              <thead className="border-b bg-muted/50 text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">Exam</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Ages</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Next sitting</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {hub.rows.map((r) => (
                  <tr key={r.path} className="align-top">
                    <th scope="row" className="px-4 py-3">
                      <Link href={r.path} className="inline-flex min-h-11 min-w-11 items-center font-semibold text-brand-accent hover:underline">{r.exam}<span className="sr-only"> age limit</span></Link>
                      {r.practise.map((p) => (
                        <a key={p.href} href={p.href} target="_blank" rel="noopener" className="flex min-h-11 items-center text-xs font-semibold text-muted-foreground hover:text-foreground hover:underline">
                          <span>
                            {p.label}<span aria-hidden="true">&nbsp;↗</span>
                            <span className="sr-only"> on PYQ Vault (opens in a new tab)</span>
                          </span>
                        </a>
                      ))}
                    </th>
                    <td className="px-4 py-3 tabular-nums">{r.ages}</td>
                    <td className="px-4 py-3">
                      {r.next}
                      {r.expected && <span className="mt-1 block w-fit rounded border border-dashed px-1.5 py-0.5 text-xs font-semibold">Expected</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-4 text-sm text-muted-foreground">
            Ages in years. <span className="font-semibold text-foreground">Expected</span> means the dates follow the latest notice read here.
          </p>
          <p className="mt-2">
            <Link href={COMPARE.path} className="inline-flex min-h-11 items-center font-semibold text-brand-accent hover:underline">Compare: {COMPARE.label}</Link>
          </p>

          <section data-surface="navy" aria-labelledby="cta-h" className="relative isolate mt-14 overflow-hidden rounded-2xl bg-navy p-6 text-navy-foreground shadow-lift sm:p-8">
            <Contours className="-right-40 -top-10 -z-10 w-[48rem] text-navy-border" />
            <h2 id="cta-h" className="text-2xl font-bold tracking-tight">How many attempts do you have?</h2>
            <p className="mt-2 text-navy-muted">Every sitting left for you, across all of these, from your date of birth and class.</p>
            <Link href="/attempts-calculator" className="mt-5 inline-flex min-h-12 items-center rounded-lg bg-brand px-5 text-sm font-semibold text-brand-foreground hover:bg-brand/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
              Open the attempts calculator
            </Link>
          </section>
        </div>
      </main>

      <PublicFooter />
    </>
  );
}
