import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { saveLead } from '@/app/actions/lead.ts';
import { ATTEMPTS_PAGE, calculatorJsonLd, noticesCited } from '@/eligibility/page.ts';
import { buildEntries, rulesReadOn } from '@/eligibility/series.ts';
import { loadSeries } from '@/lib/eligibility/series.ts';
import { jsonLd, siteJsonLd } from '@/lib/site.ts';
import { BRAND } from '@/ui/brand.ts';
import { AttemptsCalculator } from '@/ui/eligibility/AttemptsCalculator.tsx';
import { Contours } from '@/ui/parts.tsx';
import { PublicFooter, PublicHeader } from '@/ui/public/PublicChrome.tsx';

/**
 * The attempts calculator (D44, amended 2026-11-30). Public and static; the sittings are worked out in the
 * browser, and the visitor's number, city and answers are kept through saveLead before results show. The words
 * are ATTEMPTS_PAGE's; the sittings come from the database (D50) and reach the browser as rows. Rebuilt daily, and at
 * once when a notice is written (`npm run notices:set`).
 */

export const revalidate = 86400;

export const metadata: Metadata = {
  title: { absolute: `${ATTEMPTS_PAGE.title} | ${BRAND.name}` },
  description: ATTEMPTS_PAGE.description,
  alternates: { canonical: ATTEMPTS_PAGE.path },
};

const reviewedText = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="mt-14">
      <h2 id={id} className="text-2xl font-bold tracking-tight">{title}</h2>
      <div className="mt-5">{children}</div>
    </section>
  );
}

export default async function AttemptsCalculatorPage() {
  const series = await loadSeries();
  const entries = buildEntries(series);
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(siteJsonLd()) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(calculatorJsonLd(entries)) }} />
      <PublicHeader current={ATTEMPTS_PAGE.path} />

      <main>
        <section data-surface="navy" aria-labelledby="calc-h" className="relative isolate overflow-hidden bg-navy text-navy-foreground">
          <Contours className="-right-40 bottom-0 -z-10 w-[64rem] text-navy-border" />
          <div className="rise mx-auto w-full max-w-3xl px-4 pb-12 pt-8 sm:px-6 md:pb-16 md:pt-12">
            <nav aria-label="Breadcrumb">
              <ol className="flex items-center gap-2 text-sm text-navy-muted">
                <li><Link href="/" className="inline-flex min-h-11 min-w-11 items-center hover:underline">Home</Link></li>
                <li aria-hidden="true">/</li>
                <li aria-current="page">Attempts calculator</li>
              </ol>
            </nav>
            <p className="eyebrow mt-4 text-navy-accent">Attempts calculator · NDA, CDS, AFCAT, schools</p>
            <h1 id="calc-h" className="mt-3 text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl">{ATTEMPTS_PAGE.heading}</h1>
            {ATTEMPTS_PAGE.answer.map((p) => (
              <p key={p} className="mt-5 text-lg text-navy-foreground/90">{p}</p>
            ))}
            <p className="mt-6 text-sm text-navy-muted">Rules from the notices as of {reviewedText(rulesReadOn(entries))}</p>
          </div>
        </section>

        <div className="relative z-10 mx-auto -mt-6 w-full max-w-3xl px-4 sm:px-6">
          <AttemptsCalculator series={series} save={saveLead} />

          <Section id="how-h" title="How it is worked out">
            <ul className="list-disc space-y-2 pl-5 text-muted-foreground marker:text-brand-accent">
              {ATTEMPTS_PAGE.how.map((line) => <li key={line}>{line}</li>)}
            </ul>
            <Link href="/age-limit" className="mt-3 inline-flex min-h-11 items-center font-semibold text-brand-accent hover:underline">Age limits, exam by exam</Link>
          </Section>

          <Section id="faq-h" title="Questions">
            <div className="divide-y rounded-xl border bg-card shadow-card">
              {ATTEMPTS_PAGE.faq.map((f) => (
                <div key={f.q} className="px-5 py-4">
                  <h3 className="font-semibold">{f.q}</h3>
                  <p className="mt-1 text-muted-foreground">{f.a}</p>
                </div>
              ))}
            </div>
          </Section>

          <Section id="sources-h" title="Sources">
            <ol className="list-decimal pl-5 text-sm text-muted-foreground">
              {noticesCited(entries).map((n) => (
                <li key={n.title}>
                  <a href={n.url} className="inline-flex min-h-11 items-center font-semibold text-brand-accent hover:underline" rel="noopener">{n.title}</a>
                </li>
              ))}
            </ol>
          </Section>
        </div>
      </main>

      <PublicFooter />
    </>
  );
}
