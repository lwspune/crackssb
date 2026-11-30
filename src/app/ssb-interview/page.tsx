import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { signInWithGoogle } from '@/app/login/actions.ts';
import { SSB_GUIDE, guideJsonLd } from '@/guides/ssb-interview.ts';
import { jsonLd, siteJsonLd } from '@/lib/site.ts';
import { GoogleSignIn } from '@/ui/auth/GoogleSignIn.tsx';
import { BRAND } from '@/ui/brand.ts';
import { Contours } from '@/ui/parts.tsx';
import { PublicFooter, PublicHeader } from '@/ui/public/PublicChrome.tsx';

/**
 * The first guide (D43). Public and static; the words and figures are
 * SSB_GUIDE's, so this file only lays them out. The answer comes first, facts
 * in a list, every official fact sourced: what search and AI engines quote.
 */

export const metadata: Metadata = {
  title: { absolute: `SSB Interview Process, Day by Day | ${BRAND.name}` },
  description: SSB_GUIDE.description,
  alternates: { canonical: SSB_GUIDE.path },
};

const REVIEWED = new Date(`${SSB_GUIDE.reviewed}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="mt-14">
      <h2 id={id} className="text-2xl font-bold tracking-tight">{title}</h2>
      <div className="mt-5">{children}</div>
    </section>
  );
}

/** "TAT: write all 12 stories." → the test in bold, the line after it. */
function Standard({ line }: { line: string }) {
  const at = line.indexOf(':');
  return (
    <>
      <span className="font-semibold text-foreground">{line.slice(0, at)}.</span>
      {line.slice(at + 1)}
    </>
  );
}

export default function SsbInterviewGuide() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(siteJsonLd()) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(guideJsonLd()) }} />
      <PublicHeader current={SSB_GUIDE.path} />

      <main>
        <section data-surface="navy" aria-labelledby="guide-h" className="relative isolate overflow-hidden bg-navy text-navy-foreground">
          <Contours className="-right-40 bottom-0 -z-10 w-[64rem] text-navy-border" />
          <div className="rise mx-auto w-full max-w-3xl px-4 pb-12 pt-8 sm:px-6 md:pb-16 md:pt-12">
            <nav aria-label="Breadcrumb">
              <ol className="flex items-center gap-2 text-sm text-navy-muted">
                <li><Link href="/" className="inline-flex min-h-11 min-w-11 items-center hover:underline">Home</Link></li>
                <li aria-hidden="true">/</li>
                <li aria-current="page">SSB interview</li>
              </ol>
            </nav>
            <p className="eyebrow mt-4 text-navy-accent">Guide · NDA</p>
            <h1 id="guide-h" className="mt-3 text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl">{SSB_GUIDE.title}</h1>
            {SSB_GUIDE.answer.map((p) => (
              <p key={p} className="mt-5 text-lg text-navy-foreground/90">{p}</p>
            ))}
            <p className="mt-6 text-sm text-navy-muted">Reviewed {REVIEWED}</p>
          </div>
        </section>

        <div className="mx-auto w-full max-w-3xl px-4 sm:px-6">
          <Section id="facts-h" title="Key facts">
            <dl className="divide-y rounded-xl border bg-card shadow-card">
              {SSB_GUIDE.facts.map((f) => (
                <div key={f.label} className="grid gap-1 px-5 py-4 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-6">
                  <dt className="text-sm font-semibold text-muted-foreground">{f.label}</dt>
                  <dd>{f.value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-sm text-muted-foreground">Source: the UPSC notice (below).</p>
          </Section>

          <Section id="days-h" title="Day by day">
            <ol className="space-y-6">
              {SSB_GUIDE.days.map((d) => (
                <li key={d.day} className="rounded-xl border bg-card p-5 shadow-card sm:p-6">
                  <h3 className="flex items-center gap-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand text-sm font-semibold tabular-nums text-brand-foreground">
                      {String(d.day).padStart(2, '0')}
                    </span>
                    <span>
                      <span className="block text-lg font-semibold">Day {d.day}: {d.title}</span>
                      <span className="block text-sm text-muted-foreground">{d.summary}</span>
                    </span>
                  </h3>
                  <ul className="mt-4 divide-y">
                    {d.tests.map((t) => (
                      <li key={t.id} className="py-3 first:pt-0 last:pb-0">
                        <p className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                          <span className="font-semibold">
                            {t.name}
                            {t.short && <span className="text-muted-foreground"> ({t.short})</span>}
                          </span>
                          <span className="text-sm tabular-nums text-muted-foreground">{t.format}</span>
                        </p>
                        <p className="mt-1 text-sm text-muted-foreground">{t.does}</p>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
            <p className="mt-4 text-sm text-muted-foreground">{SSB_GUIDE.daysNote}</p>
          </Section>

          <Section id="olq-h" title="The 15 officer-like qualities">
            <div className="grid gap-4 sm:grid-cols-2">
              {SSB_GUIDE.olqs.map((g) => (
                <div key={g.factor} className="rounded-xl border bg-card p-5 shadow-card">
                  <h3 className="font-semibold">{g.factor}</h3>
                  <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
                    {g.qualities.map((q) => <li key={q}>{q}</li>)}
                  </ul>
                </div>
              ))}
            </div>
          </Section>

          <Section id="marks-h" title="How marks are given">
            <ul className="list-disc space-y-2 pl-5 text-muted-foreground marker:text-brand-accent">
              {SSB_GUIDE.marking.map((m) => <li key={m}>{m}</li>)}
            </ul>
          </Section>

          <Section id="standards-h" title="What assessors mark down">
            <ul className="list-disc space-y-2 pl-5 text-muted-foreground marker:text-brand-accent">
              {SSB_GUIDE.standards.map((s) => <li key={s}><Standard line={s} /></li>)}
            </ul>
          </Section>

          <Section id="faq-h" title="Questions">
            <div className="divide-y rounded-xl border bg-card shadow-card">
              {SSB_GUIDE.faq.map((f) => (
                <div key={f.q} className="px-5 py-4">
                  <h3 className="font-semibold">{f.q}</h3>
                  <p className="mt-1 text-muted-foreground">{f.a}</p>
                </div>
              ))}
            </div>
          </Section>

          <section data-surface="navy" aria-labelledby="cta-h" className="relative isolate mt-14 overflow-hidden rounded-2xl bg-navy p-6 text-navy-foreground shadow-lift sm:p-8">
            <Contours className="-right-40 -top-10 -z-10 w-[48rem] text-navy-border" />
            <h2 id="cta-h" className="text-2xl font-bold tracking-tight">Practise each test on its clock.</h2>
            <p className="mt-2 text-navy-muted">OIR, PPDT, TAT, WAT, SRT and SDT. Written on paper, marked by a mentor.</p>
            <div className="mt-5 max-w-sm text-foreground">
              <GoogleSignIn action={signInWithGoogle} next={null} />
            </div>
          </section>

          <Section id="sources-h" title="Sources">
            <ol className="list-decimal space-y-2 pl-5 text-sm text-muted-foreground">
              {SSB_GUIDE.sources.map((s) => (
                <li key={s.id}>
                  <a href={s.url} className="font-semibold text-brand-accent hover:underline" rel="noopener">{s.label}</a>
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
