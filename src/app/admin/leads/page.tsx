import type { Metadata } from 'next';
import { ageOn, entryNames, leadsSince, searchLeads, stageLabel } from '@/admin/leads.ts';
import { EXAM_FAMILIES } from '@/eligibility/lead.ts';
import { addDays } from '@/eligibility/dates.ts';
import { loadLeads } from '@/lib/admin/leads.ts';
import { requireViewerAt } from '@/lib/auth/viewer.ts';
import { formatPhone } from '@/lib/phone.ts';
import { createSupabaseServer } from '@/lib/supabase/server.ts';
import { PhoneIcon } from '@/ui/icons.tsx';
import { EmptyState, Page, PageHeader } from '@/ui/parts.tsx';

export const metadata: Metadata = { title: 'Leads' };

const when = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });
const todayInIndia = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());

/** Leads from the attempts calculator (D44 amended, 0022), newest first. The owner's view only: the database lets no one else read them. */
export default async function LeadsPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  await requireViewerAt('/admin/leads');
  const raw = (await searchParams).q;
  const q = typeof raw === 'string' ? raw.slice(0, 100) : '';

  const all = await loadLeads(await createSupabaseServer());
  const rows = searchLeads(all, q);
  const today = todayInIndia();
  const lastWeek = leadsSince(all, addDays(today, -6));

  return (
    <Page>
      <PageHeader title="Leads" lede={`From the attempts calculator · ${all.length} in all, ${lastWeek} this week.`} />
      <div className="max-w-3xl space-y-6">
        <form role="search" className="flex gap-2">
          <label htmlFor="q" className="sr-only">Search by city or number</label>
          <input
            id="q"
            name="q"
            type="search"
            defaultValue={q}
            placeholder="City or number"
            className="block min-h-12 w-full min-w-0 rounded-lg border bg-card px-3.5 text-base shadow-card focus:border-brand-accent focus:outline-none focus-visible:outline-2 focus-visible:outline-ring"
          />
          <button type="submit" className="min-h-12 shrink-0 rounded-lg bg-brand px-5 font-semibold text-brand-foreground hover:bg-brand/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
            Search
          </button>
        </form>

        {rows.length > 0 ? (
          <ul className="divide-y overflow-hidden rounded-xl border bg-card shadow-card">
            {rows.map((r) => {
              const open = entryNames(r.entriesOpen);
              return (
                <li key={r.id} className="px-5 py-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <span className="font-semibold">{r.name ?? 'No name'}</span>
                    <span className="text-sm text-muted-foreground">{when.format(new Date(r.createdAt))}</span>
                  </div>
                  <div>
                    <a href={`tel:${r.phone}`} className="inline-flex min-h-11 items-center font-semibold tabular-nums text-brand-accent hover:underline">
                      {formatPhone(r.phone)}
                    </a>
                  </div>
                  <p className="text-sm">
                    {r.city} · {stageLabel(r)} · {ageOn(r.dob, today)} yrs · {r.gender === 'female' ? 'Female' : 'Male'}
                    {r.stream && ` · ${r.stream.toUpperCase()}`}
                    {r.degree && ` · ${r.degree}`}
                    {r.marital && r.marital !== 'unmarried' && ` · ${r.marital}`}
                  </p>
                  {r.examInterest && <p className="mt-1 text-sm font-semibold">Aiming for {EXAM_FAMILIES.find((f) => f.id === r.examInterest)?.label ?? r.examInterest}</p>}
                  <p className="mt-1 text-sm text-muted-foreground">{open.length > 0 ? `Open: ${open.join(', ')}` : 'No entry open'}</p>
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState icon={<PhoneIcon />} title={q ? `No lead matches “${q}”.` : 'No leads yet.'} />
        )}
      </div>
    </Page>
  );
}
