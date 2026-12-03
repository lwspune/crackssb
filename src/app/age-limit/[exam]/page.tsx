import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { AGE_LIMIT_EXAMS, AGE_LIMIT_HUB, ageLimitJsonLd, ageLimitView, agesText } from '@/eligibility/age-limit.ts';
import { dayMonthYear, monthYear } from '@/eligibility/dates.ts';
import type { SittingAhead } from '@/eligibility/engine.ts';
import { PYQ_VAULT } from '@/eligibility/entries.ts';
import { loadEntries } from '@/lib/eligibility/series.ts';
import { jsonLd, siteJsonLd } from '@/lib/site.ts';
import { todayInIndia } from '@/lib/today.ts';
import { BRAND } from '@/ui/brand.ts';
import { Contours } from '@/ui/parts.tsx';
import { PublicFooter, PublicHeader } from '@/ui/public/PublicChrome.tsx';

/**
 * One exam's age limit: the answer first, then its sittings (a closed one until its exam, those closing in the next
 * year), each from its notice through the engine (src/eligibility/age-limit.ts, D47, D49). Rebuilt daily so the
 * sittings move on by themselves, and at once when a notice is written to the database (D50).
 */

export const revalidate = 86400;
export const dynamicParams = false;

export function generateStaticParams() {
  return AGE_LIMIT_EXAMS.map((e) => ({ exam: e.slug }));
}

type Props = { params: Promise<{ exam: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const v = ageLimitView((await params).exam, todayInIndia(), await loadEntries());
  return { title: { absolute: `${v.title} | ${BRAND.name}` }, description: v.description, alternates: { canonical: v.path } };
}

const d = dayMonthYear;
const reviewedText = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/** A sitting's date as it is known: printed or scheduled by a calendar (named under it), or about a month while expected. */
function dateText(r: SittingAhead, date: string): string {
  return r.projected && !r.datedBy ? `about ${monthYear(date)}` : d(date);
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="mt-14">
      <h2 id={id} className="text-2xl font-bold tracking-tight">{title}</h2>
      <div className="mt-5">{children}</div>
    </section>
  );
}

export default async function AgeLimitPage({ params }: Props) {
  const today = todayInIndia();
  const v = ageLimitView((await params).exam, today, await loadEntries());
  const single = v.sections.length === 1;
  const vault = [...new Map(v.sections.flatMap((s) => (s.pyqVault ? [[s.pyqVault.path, s.pyqVault] as const] : []))).values()];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(siteJsonLd()) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ageLimitJsonLd(v)) }} />
      <PublicHeader current={v.path} />

      <main>
        <section data-surface="navy" aria-labelledby="age-h" className="relative isolate overflow-hidden bg-navy text-navy-foreground">
          <Contours className="-right-40 bottom-0 -z-10 w-[64rem] text-navy-border" />
          <div className="rise mx-auto w-full max-w-3xl px-4 pb-12 pt-8 sm:px-6 md:pb-16 md:pt-12">
            <nav aria-label="Breadcrumb">
              <ol className="flex flex-wrap items-center gap-2 text-sm text-navy-muted">
                <li><Link href="/" className="inline-flex min-h-11 min-w-11 items-center hover:underline">Home</Link></li>
                <li aria-hidden="true">/</li>
                <li><Link href={AGE_LIMIT_HUB.path} className="inline-flex min-h-11 items-center hover:underline">Age limits</Link></li>
                <li aria-hidden="true">/</li>
                <li aria-current="page">{v.exam}</li>
              </ol>
            </nav>
            <p className="eyebrow mt-4 text-navy-accent">Age limit · from the official notices</p>
            <h1 id="age-h" className="mt-3 text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl">{v.title}</h1>
            {v.answer.map((p) => (
              <p key={p} className="mt-5 text-lg text-navy-foreground/90">{p}</p>
            ))}
            <p className="mt-6 text-sm text-navy-muted">Rules from the notices as of {reviewedText(v.reviewed)}</p>
          </div>
        </section>

        <div className="mx-auto w-full max-w-3xl px-4 sm:px-6">
          {v.sections.map((s) => (
            <Section key={s.entryId} id={`${s.entryId}-h`} title={single ? 'Sittings' : s.name}>
              <p className="text-muted-foreground">{s.summary}</p>
              <div className="mt-4 overflow-hidden rounded-xl border bg-card shadow-card">
                <table className="w-full text-left text-sm">
                  <caption className="sr-only">{`${s.name}: birth dates allowed for each sitting`}</caption>
                  <thead className="border-b bg-muted/50 text-xs uppercase tracking-wide text-muted-foreground">
                    <tr>
                      <th scope="col" className="px-4 py-3 font-semibold">Sitting</th>
                      <th scope="col" className="px-4 py-3 font-semibold">Born between</th>
                      <th scope="col" className="px-4 py-3 font-semibold">Dates</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {s.rows.map((r) => (
                      <tr key={r.label} className="align-top">
                        <th scope="row" className="px-4 py-3 font-semibold">
                          {r.label}
                          {r.closed && <span className="mt-1 block w-fit rounded bg-muted px-1.5 py-0.5 text-xs font-semibold text-muted-foreground">Closed</span>}
                          {r.projected && <span className="mt-1 block w-fit rounded border border-dashed px-1.5 py-0.5 text-xs font-semibold">Expected</span>}
                        </th>
                        <td className="px-4 py-3 tabular-nums">
                          {d(r.born[0])} – {d(r.born[1])}
                          <span className="mt-1 block text-xs text-muted-foreground">aged {agesText(r.ages)} on {d(r.ageOn)}</span>
                        </td>
                        <td className="px-4 py-3 tabular-nums">
                          <span className="block"><span className="text-muted-foreground">Apply by</span> {dateText(r, r.applyBy)}</span>
                          {r.exam && <span className="mt-1 block"><span className="text-muted-foreground">Exam</span> {dateText(r, r.exam)}</span>}
                          {r.datedBy && <span className="mt-1 block text-xs text-muted-foreground">{r.datedBy.title}</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <ul className="mt-4 list-disc space-y-1 pl-5 text-sm text-muted-foreground marker:text-brand-accent">
                {s.rules.map((rule) => <li key={rule}>{rule}</li>)}
              </ul>
            </Section>
          ))}
          <p className="mt-6 text-sm text-muted-foreground">
            Both birth dates are included. <span className="font-semibold text-foreground">Closed</span>: applications are over, selection is still ahead. <span className="font-semibold text-foreground">Expected</span>: the dates follow the latest notice read here; check the new notice before you apply.
          </p>
          {v.compare && (
            <p className="mt-2">
              <Link href={v.compare.path} className="inline-flex min-h-11 items-center font-semibold text-brand-accent hover:underline">Compare: {v.compare.label}</Link>
            </p>
          )}

          <section data-surface="navy" aria-labelledby="cta-h" className="relative isolate mt-14 overflow-hidden rounded-2xl bg-navy p-6 text-navy-foreground shadow-lift sm:p-8">
            <Contours className="-right-40 -top-10 -z-10 w-[48rem] text-navy-border" />
            <h2 id="cta-h" className="text-2xl font-bold tracking-tight">How many attempts do you have?</h2>
            <p className="mt-2 text-navy-muted">Every sitting left for you, from your date of birth and class.</p>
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

          <Section id="next-h" title="Prepare">
            <ul className="space-y-1">
              {vault.map((p) => (
                <li key={p.path}>
                  <a href={`${PYQ_VAULT}${p.path}`} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center font-semibold text-brand-accent hover:underline">
                    Written exam: {p.label} on PYQ Vault<span className="sr-only"> (opens in a new tab)</span>
                  </a>
                </li>
              ))}
              {v.sections.some((s) => s.ssb) && (
                <li>
                  <Link href="/ssb-interview" className="inline-flex min-h-11 items-center font-semibold text-brand-accent hover:underline">After the written: the SSB interview, day by day</Link>
                </li>
              )}
            </ul>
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
