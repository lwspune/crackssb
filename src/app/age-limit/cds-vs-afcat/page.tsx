import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { AGE_LIMIT_HUB, COMPARE, compareJsonLd, compareView } from '@/eligibility/age-limit.ts';
import { dayMonthYear } from '@/eligibility/dates.ts';
import { loadEntries } from '@/lib/eligibility/series.ts';
import { jsonLd, siteJsonLd } from '@/lib/site.ts';
import { todayInIndia } from '@/lib/today.ts';
import { BRAND } from '@/ui/brand.ts';
import { Contours } from '@/ui/parts.tsx';
import { PublicFooter, PublicHeader } from '@/ui/public/PublicChrome.tsx';

/**
 * CDS beside AFCAT (D49): each academy and branch, its ages and the next sitting's birth dates, from the same views as
 * the two exams' own pages (src/eligibility/age-limit.ts). Rebuilt daily, as they are.
 */

export const revalidate = 86400;

export async function generateMetadata(): Promise<Metadata> {
  const v = compareView(todayInIndia(), await loadEntries());
  return { title: { absolute: `${v.title} | ${BRAND.name}` }, description: v.description, alternates: { canonical: v.path } };
}

const d = dayMonthYear;
const reviewedText = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="mt-14">
      <h2 id={id} className="text-2xl font-bold tracking-tight">{title}</h2>
      <div className="mt-5">{children}</div>
    </section>
  );
}

export default async function CompareAgeLimits() {
  const v = compareView(todayInIndia(), await loadEntries());
  const pages = [...new Map(v.rows.map((r) => [r.path, r.exam] as const)).entries()];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(siteJsonLd()) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(compareJsonLd(v)) }} />
      <PublicHeader current={COMPARE.path} />

      <main>
        <section data-surface="navy" aria-labelledby="cmp-h" className="relative isolate overflow-hidden bg-navy text-navy-foreground">
          <Contours className="-right-40 bottom-0 -z-10 w-[64rem] text-navy-border" />
          <div className="rise mx-auto w-full max-w-3xl px-4 pb-12 pt-8 sm:px-6 md:pb-16 md:pt-12">
            <nav aria-label="Breadcrumb">
              <ol className="flex flex-wrap items-center gap-2 text-sm text-navy-muted">
                <li><Link href="/" className="inline-flex min-h-11 min-w-11 items-center hover:underline">Home</Link></li>
                <li aria-hidden="true">/</li>
                <li><Link href={AGE_LIMIT_HUB.path} className="inline-flex min-h-11 items-center hover:underline">Age limits</Link></li>
                <li aria-hidden="true">/</li>
                <li aria-current="page">{COMPARE.crumb}</li>
              </ol>
            </nav>
            <p className="eyebrow mt-4 text-navy-accent">Age limits · from the official notices</p>
            <h1 id="cmp-h" className="mt-3 text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl">{v.title}</h1>
            {v.answer.map((p) => (
              <p key={p} className="mt-5 text-lg text-navy-foreground/90">{p}</p>
            ))}
            <p className="mt-6 text-sm text-navy-muted">Rules from the notices as of {reviewedText(v.reviewed)}</p>
          </div>
        </section>

        <div className="mx-auto w-full max-w-3xl px-4 sm:px-6">
          <Section id="rows-h" title="Side by side">
            <div className="overflow-hidden rounded-xl border bg-card shadow-card">
              <table className="w-full text-left text-sm">
                <caption className="sr-only">CDS and AFCAT: ages, who may apply, and the birth dates for each one&apos;s next sitting</caption>
                <thead className="border-b bg-muted/50 text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-semibold">Entry</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Ages</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Next sitting: born between</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {v.rows.map((r) => (
                    <tr key={r.entryId} className="align-top">
                      <th scope="row" className="px-4 py-3">
                        <span className="font-semibold">{r.exam} {r.name}</span>
                        <span className="mt-1 block text-xs font-normal text-muted-foreground">{r.who}</span>
                      </th>
                      <td className="px-4 py-3 tabular-nums">{r.ages}</td>
                      <td className="px-4 py-3 tabular-nums">
                        <span className="font-semibold">{r.sitting.label}</span>
                        {r.sitting.projected && <span className="ml-2 rounded border border-dashed px-1.5 py-0.5 text-xs font-semibold">Expected</span>}
                        <span className="mt-1 block">{d(r.sitting.born[0])} – {d(r.sitting.born[1])}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-4 text-sm text-muted-foreground">
              Ages in years. Both birth dates are included. <span className="font-semibold text-foreground">Expected</span>: the dates follow the latest notice read here.
            </p>
            <ul className="mt-4 space-y-1">
              {pages.map(([path, exam]) => (
                <li key={path}>
                  <Link href={path} className="inline-flex min-h-11 items-center font-semibold text-brand-accent hover:underline">Every {exam} sitting and exam date</Link>
                </li>
              ))}
            </ul>
          </Section>

          <section data-surface="navy" aria-labelledby="cta-h" className="relative isolate mt-14 overflow-hidden rounded-2xl bg-navy p-6 text-navy-foreground shadow-lift sm:p-8">
            <Contours className="-right-40 -top-10 -z-10 w-[48rem] text-navy-border" />
            <h2 id="cta-h" className="text-2xl font-bold tracking-tight">How many attempts do you have?</h2>
            <p className="mt-2 text-navy-muted">Every CDS and AFCAT sitting left for you, from your date of birth and degree.</p>
            <Link href="/attempts-calculator" className="mt-5 inline-flex min-h-12 items-center rounded-lg bg-brand px-5 text-sm font-semibold text-brand-foreground hover:bg-brand/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
              Open the attempts calculator
            </Link>
          </section>

          <Section id="faq-h" title="Questions">
            <div className="divide-y rounded-xl border bg-card shadow-card">
              {v.faq.map((f) => (
                <div key={f.q} className="px-5 py-4">
                  <h3 className="font-semibold">{f.q}</h3>
                  <p className="mt-1 text-muted-foreground">{f.a}</p>
                </div>
              ))}
            </div>
          </Section>

          <Section id="sources-h" title="Sources">
            <ol className="list-decimal pl-5 text-sm text-muted-foreground">
              {v.notices.map((n) => (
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
