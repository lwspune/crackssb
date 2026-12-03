'use client';

import { useId, useMemo, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import Link from 'next/link';
import type { SaveLeadResult } from '@/app/actions/lead.ts';
import { dayMonthYear, monthYear } from '@/eligibility/dates.ts';
import type { IsoDate } from '@/eligibility/dates.ts';
import { checkEligibility } from '@/eligibility/engine.ts';
import type { EntryResult, Profile, SittingResult, Stage } from '@/eligibility/engine.ts';
import { PYQ_VAULT } from '@/eligibility/entries.ts';
import type { Notice } from '@/eligibility/entries.ts';
import { buildEntries } from '@/eligibility/series.ts';
import type { SeriesRow } from '@/eligibility/series.ts';
import { CONSENT_TEXT, EXAM_FAMILIES, familyOf, needsMarital, parseLead } from '@/eligibility/lead.ts';
import type { ExamFamily, LeadField, LeadInput } from '@/eligibility/lead.ts';
import { INPUT } from '@/ui/staff/PasswordField.tsx';

/**
 * The attempts calculator (D44, amended 2026-11-30). A mobile number, city and consent are required: the answers
 * are checked here first, kept through `save` (the saveLead server action), and only then shown. The sittings are
 * worked out here, in the browser, from `series` (the database's rows, D50, read by the page); the server works out its
 * own copy to keep. `today` is for tests; on the page it is the device's own date.
 */

const PRIMARY =
  'inline-flex min-h-12 items-center justify-center rounded-lg bg-brand px-5 text-base font-semibold text-brand-foreground hover:bg-brand/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-wait disabled:opacity-70';
const LINK = 'inline-flex min-h-11 items-center font-semibold text-brand-accent hover:underline';

const CLASSES = [4, 5, 6, 7, 8, 9, 10, 11, 12] as const;
type Now = `class-${(typeof CLASSES)[number]}` | 'passed12' | 'college' | 'graduate';

function localToday(): IsoDate {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function stageOf(now: Now, year: number, of: number): Stage {
  if (now.startsWith('class-')) return { kind: 'school', cls: Number(now.slice(6)) };
  if (now === 'college') return { kind: 'college', year, of };
  return { kind: now as 'passed12' | 'graduate' };
}

const pastClass10 = (now: Now) => now === 'class-11' || now === 'class-12' || now === 'passed12' || now === 'college' || now === 'graduate';

function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-semibold">{label}</label>
      {hint && <p id={`${id}-hint`} className="mt-0.5 text-sm text-muted-foreground">{hint}</p>}
      <div className="mt-1.5">{children}</div>
    </div>
  );
}

function Choice<T extends string>({ name, legend, value, options, onChange, firstId, invalid }: { name: string; legend: string; value: T | ''; options: readonly (readonly [T, string])[]; onChange: (v: T) => void; firstId?: string; invalid?: boolean }) {
  return (
    <fieldset aria-invalid={invalid}>
      <legend className="text-sm font-semibold">{legend}</legend>
      <div className="mt-1.5 flex flex-wrap gap-2">
        {options.map(([v, label], i) => (
          <label
            key={v}
            className="inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-lg border bg-card px-4 text-base shadow-card has-[:checked]:border-brand-accent has-[:checked]:font-semibold has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring"
          >
            <input id={i === 0 ? firstId : undefined} type="radio" name={name} value={v} checked={value === v} onChange={() => onChange(v)} className="size-4 accent-[hsl(var(--brand))]" />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function AttemptsCalculator({ series, today, save }: { series: readonly SeriesRow[]; today?: IsoDate; save: (input: LeadInput & { website: string }) => Promise<SaveLeadResult> }) {
  const entries = useMemo(() => buildEntries(series), [series]);
  const uid = useId();
  const [dob, setDob] = useState('');
  const [gender, setGender] = useState<Profile['gender']>('male');
  const [now, setNow] = useState<Now>('class-10');
  const [stream, setStream] = useState<'' | NonNullable<Profile['stream']>>('');
  const [degree, setDegree] = useState<'' | NonNullable<Profile['degree']>>('');
  const [year, setYear] = useState(1);
  const [of, setOf] = useState(3);
  const [marital, setMarital] = useState<'' | NonNullable<Profile['marital']>>('');
  const [exam, setExam] = useState<'' | ExamFamily>('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [consent, setConsent] = useState(false);
  const website = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<{ field?: LeadField; message: string } | null>(null);
  const [results, setResults] = useState<{ list: EntryResult[]; exam: ExamFamily | null } | null>(null);

  const inCollege = now === 'college';
  const showDegree = inCollege || now === 'graduate';
  const stage = stageOf(now, year, of);
  const askMarital = needsMarital(stage, exam || undefined);
  const ids: Partial<Record<LeadField, string>> = {
    name: `${uid}-name`, phone: `${uid}-phone`, city: `${uid}-city`, consent: `${uid}-consent`, dob: `${uid}-dob`, marital: `${uid}-marital`,
  };
  const invalid = (f: LeadField) => (error?.field === f ? true : undefined);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (pending) return;
    const day = today ?? localToday();
    const input: LeadInput = {
      name,
      phone,
      city,
      consent,
      dob,
      gender,
      stage,
      ...(exam ? { exam } : {}),
      ...(askMarital && marital ? { marital } : {}),
      ...(pastClass10(now) && stream ? { stream } : {}),
      ...(showDegree && degree ? { degree } : {}),
    };
    const parsed = parseLead(input, day);
    if (!parsed.ok) {
      setResults(null);
      setError({ field: parsed.field, message: parsed.message });
      const id = ids[parsed.field];
      if (id) document.getElementById(id)?.focus();
      return;
    }
    setError(null);
    setPending(true);
    try {
      const saved = await save({ ...input, website: website.current?.value ?? '' });
      if (!saved.ok) {
        setResults(null);
        setError({ field: saved.field, message: saved.message });
        return;
      }
      setResults({ list: checkEligibility(input, day, entries), exam: exam || null });
    } catch {
      setResults(null);
      setError({ message: 'Could not save. Check your connection and try again.' });
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      <form onSubmit={submit} noValidate className="rounded-2xl border bg-card p-5 shadow-lift sm:p-6">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field id={`${uid}-dob`} label="Date of birth">
            <input id={`${uid}-dob`} type="date" value={dob} onChange={(e) => setDob(e.target.value)} required aria-invalid={invalid('dob')} className={INPUT} />
          </Field>
          <Field id={`${uid}-now`} label="Studying now">
            <select id={`${uid}-now`} value={now} onChange={(e) => setNow(e.target.value as Now)} className={INPUT}>
              {CLASSES.map((c) => <option key={c} value={`class-${c}`}>Class {c}</option>)}
              <option value="passed12">Class 12 passed, not in college</option>
              <option value="college">In college</option>
              <option value="graduate">Graduate</option>
            </select>
          </Field>
          <div>
            <Choice name={`${uid}-gender`} legend="Gender" value={gender} options={[['male', 'Male'], ['female', 'Female']]} onChange={setGender} />
          </div>
          <Field id={`${uid}-exam`} label="Exam you’re aiming for (optional)">
            <select id={`${uid}-exam`} value={exam} onChange={(e) => setExam(e.target.value as typeof exam)} className={INPUT}>
              <option value="">Any: show me everything</option>
              {EXAM_FAMILIES.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
            </select>
          </Field>
          {pastClass10(now) && (
            <Field id={`${uid}-stream`} label="Class 12 subjects">
              <select id={`${uid}-stream`} value={stream} onChange={(e) => setStream(e.target.value as typeof stream)} className={INPUT}>
                <option value="">Not sure yet</option>
                <option value="pcm">Physics, Chemistry and Maths (PCM)</option>
                <option value="pm">Physics and Maths, without Chemistry (e.g. with Computer Science)</option>
                <option value="other">Biology without Maths (PCB), commerce, arts or other</option>
              </select>
            </Field>
          )}
          {showDegree && (
            <Field id={`${uid}-degree`} label="Degree">
              <select id={`${uid}-degree`} value={degree} onChange={(e) => setDegree(e.target.value as typeof degree)} className={INPUT}>
                <option value="">Not sure yet</option>
                <option value="engineering">Engineering (BE / B.Tech)</option>
                <option value="bsc-physics">B.Sc. with Physics</option>
                <option value="other">Any other degree</option>
              </select>
            </Field>
          )}
          {inCollege && (
            <div className="grid grid-cols-2 gap-3">
              <Field id={`${uid}-year`} label="Year of degree">
                <select id={`${uid}-year`} value={year} onChange={(e) => setYear(Number(e.target.value))} className={INPUT}>
                  {[1, 2, 3, 4, 5].map((y) => <option key={y} value={y}>Year {y}</option>)}
                </select>
              </Field>
              <Field id={`${uid}-of`} label="Degree length">
                <select id={`${uid}-of`} value={of} onChange={(e) => setOf(Number(e.target.value))} className={INPUT}>
                  {[3, 4, 5].map((n) => <option key={n} value={n}>{n} years</option>)}
                </select>
              </Field>
            </div>
          )}
          {askMarital && (
            <div className="sm:col-span-2">
              <Choice
                name={`${uid}-marital-choice`}
                legend="Marital status"
                value={marital}
                options={[['unmarried', 'Unmarried'], ['married', 'Married'], ['widowed-divorced', 'Widowed or divorced']]}
                onChange={setMarital}
                firstId={`${uid}-marital`}
                invalid={invalid('marital')}
              />
            </div>
          )}

          <div className="grid gap-5 border-t pt-5 sm:col-span-2 sm:grid-cols-2">
            <Field id={`${uid}-name`} label="Candidate’s name">
              <input
                id={`${uid}-name`}
                type="text"
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                maxLength={80}
                aria-invalid={invalid('name')}
                className={INPUT}
              />
            </Field>
            <Field id={`${uid}-phone`} label="Mobile number" hint="A parent’s number if you are under 18.">
              <input
                id={`${uid}-phone`}
                type="tel"
                inputMode="tel"
                autoComplete="tel-national"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
                maxLength={16}
                aria-describedby={`${uid}-phone-hint`}
                aria-invalid={invalid('phone')}
                className={INPUT}
              />
            </Field>
            <Field id={`${uid}-city`} label="City">
              <input
                id={`${uid}-city`}
                type="text"
                autoComplete="address-level2"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                required
                maxLength={60}
                aria-invalid={invalid('city')}
                className={INPUT}
              />
            </Field>
            <label className="flex items-start gap-3 rounded-lg border bg-accent/50 p-4 text-sm sm:col-span-2 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring">
              <input
                id={`${uid}-consent`}
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                aria-invalid={invalid('consent')}
                className="mt-0.5 size-5 shrink-0 accent-[hsl(var(--brand))]"
              />
              <span>{CONSENT_TEXT}</span>
            </label>
          </div>
          {/* Never seen or reached by a person; a bot that fills it is told it worked and nothing is kept. */}
          <div aria-hidden="true" className="sr-only">
            <label htmlFor={`${uid}-website`}>Website</label>
            <input id={`${uid}-website`} ref={website} name="website" type="text" tabIndex={-1} autoComplete="off" defaultValue="" />
          </div>
        </div>
        <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2">
          <button type="submit" disabled={pending} className={PRIMARY}>{pending ? 'Saving…' : 'See my attempts'}</button>
          <Link href="/privacy" className="inline-flex min-h-11 items-center text-sm text-muted-foreground underline hover:text-foreground">How we keep your details</Link>
        </div>
        {error && <p role="alert" className="mt-4 font-semibold text-destructive">{error.message}</p>}
      </form>

      <div aria-live="polite">{results && <Results {...results} />}</div>
    </div>
  );
}


/** When an entry's first sitting is: its exam, or for TES (no exam) the day applications close. */
const firstDate = (r: EntryResult) => r.sittings[0].exam ?? r.sittings[0].applyBy;

/**
 * One list, earliest first sitting first (D46). An exam aimed for comes before the rest, marked; if none of its
 * entries is open, a note at the top says so and why, and the rest still show.
 */
function Results({ list, exam }: { list: EntryResult[]; exam: ExamFamily | null }) {
  const chosen = (r: EntryResult) => exam !== null && familyOf(r.entry.id) === exam;
  const open = list
    .filter((r) => r.sittings.length > 0)
    .sort((a, b) => Number(chosen(b)) - Number(chosen(a)) || (firstDate(a) < firstDate(b) ? -1 : firstDate(a) > firstDate(b) ? 1 : 0));
  const closed = list.filter((r) => r.sittings.length === 0);
  const missed = exam !== null && !open.some(chosen) ? closed.find(chosen) : undefined;
  const examLabel = EXAM_FAMILIES.find((f) => f.id === exam)?.label;

  return (
    <div className="mt-10">
      <h2 className="text-2xl font-bold tracking-tight">
        {open.length === 0 ? 'No entry is open to you.' : `${open.length} of ${list.length} entries open to you.`}
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">
        <span className="font-semibold text-foreground">Expected</span> means the dates follow the latest notice read here, moved on a year or more. Read the new notice before you apply.
      </p>

      {missed && (
        <p role="status" className="mt-6 rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm">
          <span className="font-semibold">{examLabel} is not open to you:</span> {missed.reason}
        </p>
      )}

      {open.length > 0 && <div className="mt-6 grid gap-4">{open.map((r) => <EntryCard key={r.entry.id} r={r} chosen={chosen(r)} />)}</div>}

      {closed.length > 0 && (
        <section aria-labelledby="closed-h" className="mt-10">
          <h2 id="closed-h" className="eyebrow text-muted-foreground">Not open to you</h2>
          <ul className="mt-3 divide-y rounded-xl border bg-card shadow-card">
            {closed.map((r) => (
              <li key={r.entry.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-5 py-3">
                <span className="font-semibold">{r.entry.name}</span>
                <span className="text-sm text-muted-foreground">{r.reason}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function when(s: SittingResult): string {
  if (s.projected) return s.exam ? `exam about ${monthYear(s.exam)}` : `apply about ${monthYear(s.applyBy)}`;
  return `apply by ${dayMonthYear(s.applyBy)}${s.exam ? ` · exam ${dayMonthYear(s.exam)}` : ''}`;
}

/** Sittings shown before the rest fold away. */
const SHOWN = 3;

function Sittings({ list, className }: { list: readonly SittingResult[]; className: string }) {
  return (
    <ol className={`divide-y ${className}`}>
      {list.map((s) => (
        <li key={s.label} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-2.5">
          <span className="font-semibold tabular-nums">{s.label}</span>
          <span className="text-sm text-muted-foreground">
            {s.projected && <span className="mr-2 rounded border border-dashed px-1.5 py-0.5 text-xs font-semibold text-foreground">Expected</span>}
            {when(s)}
          </span>
        </li>
      ))}
    </ol>
  );
}

function EntryCard({ r, chosen }: { r: EntryResult; chosen: boolean }) {
  const id = `entry-${r.entry.id}`;
  const notices = [...new Map(r.sittings.map((s) => [s.notice.title, s.notice] as const)).values()] as Notice[];
  const n = r.sittings.length;
  return (
    <article aria-labelledby={id} className={`rounded-xl border bg-card p-5 shadow-card sm:p-6 ${chosen ? 'border-brand-accent ring-1 ring-brand-accent' : ''}`}>
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div className="min-w-0">
          {chosen && <p className="eyebrow mb-1 text-brand-accent">Your choice</p>}
          <h3 id={id} className="text-lg font-semibold">{r.entry.name}</h3>
          <p className="text-sm text-muted-foreground">{r.entry.summary}</p>
        </div>
        <p className="text-lg font-bold tabular-nums">{n} {n === 1 ? 'sitting' : 'sittings'}</p>
      </div>

      {r.open && (
        <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-accent px-3 py-1 text-sm font-semibold text-accent-foreground">
          <span aria-hidden="true" className="size-2 rounded-full bg-correct" />
          Open now. Applications close {dayMonthYear(r.open.applyBy)}.
        </p>
      )}

      <Sittings list={r.sittings.slice(0, SHOWN)} className="mt-4 border-y" />
      {n > SHOWN && (
        <details className="group border-b">
          <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-brand-accent hover:underline">
            All {n} sittings, to {r.sittings[n - 1].label}
          </summary>
          <Sittings list={r.sittings.slice(SHOWN)} className="border-t" />
        </details>
      )}

      {r.notes.length > 0 && (
        <ul className="mt-4 list-disc space-y-1 pl-5 text-sm text-muted-foreground marker:text-brand-accent">
          {r.notes.map((note) => <li key={note}>{note}</li>)}
        </ul>
      )}

      <div className="mt-3 flex flex-wrap gap-x-5">
        {r.entry.pyqVault && (
          <a href={`${PYQ_VAULT}${r.entry.pyqVault.path}`} target="_blank" rel="noopener" className={LINK}>
            {r.entry.pyqVault.label} on PYQ Vault<span aria-hidden="true" className="ml-1">↗</span>
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        )}
        {r.entry.ssb && <Link href="/ssb-interview" className={LINK}>SSB guide</Link>}
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        Source:{' '}
        {notices.map((nt, i) => (
          <span key={nt.title}>
            {i > 0 && ', '}
            <a href={nt.url} className="underline hover:text-foreground" rel="noopener">{nt.title}</a>
          </span>
        ))}
      </p>
    </article>
  );
}
